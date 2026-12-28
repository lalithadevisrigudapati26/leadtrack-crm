import assert from "node:assert/strict";
import {
  demoCreateAgent,
  demoCreateLead,
  demoCreateMeeting,
  demoDeactivateAndReassignAgent,
  demoDeleteLead,
  demoGetDashboard,
  demoGetLeadDetail,
  demoListLeads,
  demoListMeetings,
  demoListProfiles,
  demoUpdateLead,
  demoUpdateMeetingStatus,
  demoUpsertTarget,
  getDemoProfileById,
  resetDemoDatabase,
  verifyDemoCredentials,
} from "../src/lib/demo-store";
import { DEMO_IDS, DEMO_PASSWORD } from "../src/lib/demo-seed";
import { AppError } from "../src/lib/errors";
import { computeTargetVsActual } from "../src/lib/analytics";
import { createLeadSchema, updateLeadSchema } from "../src/lib/validation";
import {
  buildLeadFilterSearchParams,
  computeFilteredLeadTotals,
  parseLeadFiltersFromParams,
} from "../src/lib/lead-filters";
import {
  computeAchievementPct,
  getCurrentMonthKey,
  getIstDateKey,
  getIstMonthKey,
  normalizePhoneNumber,
} from "../src/lib/utils";

function expectForbidden(fn: () => unknown, label: string) {
  try {
    fn();
    throw new Error(`Expected 403 Forbidden for: ${label}`);
  } catch (err) {
    assert(err instanceof AppError, `${label} threw non-AppError: ${String(err)}`);
    assert.equal(err.status, 403, `${label} expected 403, got ${err.status} (${err.message})`);
    console.log(`  PASS [403]: ${label}`);
  }
}

async function run() {
  console.log("=== LeadTrack Rules & Security Verification ===\n");
  resetDemoDatabase();

  // 1. Login tests
  const admin = verifyDemoCredentials("admin@leadtrack.demo", DEMO_PASSWORD);
  const doNorth = verifyDemoCredentials("priya.nair@leadtrack.demo", DEMO_PASSWORD);
  const doSouth = verifyDemoCredentials("rohan.kulkarni@leadtrack.demo", DEMO_PASSWORD);
  const aarav = verifyDemoCredentials("aarav.sharma@leadtrack.demo", DEMO_PASSWORD);
  const ananya = verifyDemoCredentials("ananya.rao@leadtrack.demo", DEMO_PASSWORD);
  console.log("PASS: Different role login (Master Admin, 2 DOs, 2 Agents)");

  // Invalid password must reject with 401
  assert.throws(
    () => verifyDemoCredentials("admin@leadtrack.demo", "wrong-password"),
    (err) => err instanceof AppError && err.status === 401
  );
  console.log("PASS: Invalid credentials rejected with 401");

  // 2. Role data scoping
  const adminLeads = demoListLeads(admin);
  const northLeads = demoListLeads(doNorth);
  const southLeads = demoListLeads(doSouth);
  const aaravLeads = demoListLeads(aarav);
  assert.equal(adminLeads.length, 18, "Master Admin should see all 18 leads");
  assert.equal(northLeads.length, 10, "DO North should see 10 leads");
  assert.equal(southLeads.length, 8, "DO South should see 8 leads");
  assert.equal(aaravLeads.length, 4, "Agent Aarav should see 4 leads");
  assert(northLeads.every((l) => l.team_id === DEMO_IDS.teamNorth));
  assert(southLeads.every((l) => l.team_id === DEMO_IDS.teamSouth));
  assert(aaravLeads.every((l) => l.assigned_agent_id === DEMO_IDS.agentAarav));
  console.log("PASS: Strict role scoping (Admin=18, DO North=10, DO South=8, Agent=4)");

  // 3. Stale leads detection (14+ days inactive)
  const staleAll = demoListLeads(admin, { staleOnly: true });
  assert.equal(staleAll.length, 4, "Expected 4 stale leads inactive 14+ days");
  console.log("PASS: Stale lead detection (4 open leads >14 days inactive)");

  // 4. Empty state filter
  const noMatches = demoListLeads(admin, { search: "zzzxxyyy-nonexistent-lead-999" });
  assert.equal(noMatches.length, 0);
  console.log("PASS: Empty state search returns 0 leads");

  // 5. Cross-DO access denial
  const southLead = southLeads[0]!;
  expectForbidden(() => demoGetLeadDetail(doNorth, southLead.id), "DO North reading DO South lead");
  expectForbidden(
    () => demoUpdateLead(doNorth, southLead.id, { notes: "tamper" }),
    "DO North updating DO South lead"
  );
  expectForbidden(() => demoDeleteLead(doNorth, southLead.id), "DO North deleting DO South lead");
  expectForbidden(
    () => demoListLeads(doNorth, { teamId: DEMO_IDS.teamSouth }),
    "DO North filtering leads by DO South team"
  );
  expectForbidden(
    () =>
      demoCreateLead(doNorth, {
        full_name: "Cross DO Leak",
        phone: "+91 90000 00000",
        policy_type: "Term Life",
        estimated_premium: 50000,
        stage: "New",
        source: "Referral",
        team_id: DEMO_IDS.teamSouth,
      }),
    "DO North creating lead in DO South team"
  );
  expectForbidden(
    () =>
      demoUpsertTarget(doNorth, {
        team_id: DEMO_IDS.teamSouth,
        month: getCurrentMonthKey(),
        target_premium: 999999,
        target_policies: 1,
      }),
    "DO North modifying DO South target"
  );
  const southMeeting = demoListMeetings(doSouth)[0]!;
  expectForbidden(
    () => demoUpdateMeetingStatus(doNorth, southMeeting.id, "rejected"),
    "DO North updating DO South meeting"
  );

  // 6. Unauthorized admin/DO access denial for Agent
  expectForbidden(
    () => demoListLeads(aarav, { agentId: DEMO_IDS.agentMeera }),
    "Agent viewing another agent's leads"
  );
  expectForbidden(() => demoDeleteLead(aarav, aaravLeads[0]!.id), "Agent deleting a lead");
  expectForbidden(
    () =>
      demoUpsertTarget(aarav, {
        team_id: DEMO_IDS.teamNorth,
        month: getCurrentMonthKey(),
        target_premium: 1,
        target_policies: 1,
      }),
    "Agent modifying monthly targets"
  );
  expectForbidden(
    () => demoUpdateMeetingStatus(aarav, demoListMeetings(aarav)[0]!.id, "approved"),
    "Agent approving meeting request"
  );
  expectForbidden(
    () =>
      demoDeactivateAndReassignAgent(
        aarav,
        DEMO_IDS.agentKabir,
        DEMO_IDS.agentMeera,
        false
      ),
    "Agent deactivating another agent"
  );
  // TC03: DO can create agents inside their own team; cross-DO & Agent creation denied; Admin retains global access
  expectForbidden(
    () =>
      demoCreateAgent(aarav, {
        full_name: "Agent Unauth",
        email: "agent-unauth@leadtrack.demo",
        team_id: DEMO_IDS.teamNorth,
        password: "Password123!",
      }),
    "TC03: Agent creating new agent"
  );
  expectForbidden(
    () =>
      demoCreateAgent(doNorth, {
        full_name: "Cross DO Agent",
        email: "cross-do-agent@leadtrack.demo",
        team_id: DEMO_IDS.teamSouth,
        password: "Password123!",
      }),
    "TC03: DO North creating agent in South team"
  );
  const doCreatedAgent = demoCreateAgent(doNorth, {
    full_name: "North New Recruit",
    email: "north.recruit@leadtrack.demo",
    phone: "+91 98111 99900",
    team_id: DEMO_IDS.teamNorth,
    password: "RecruitPassword1!",
  });
  assert.equal(doCreatedAgent.role, "agent");
  assert.equal(doCreatedAgent.team_id, DEMO_IDS.teamNorth);
  const loggedInRecruit = verifyDemoCredentials(
    "north.recruit@leadtrack.demo",
    "RecruitPassword1!"
  );
  assert.equal(loggedInRecruit.id, doCreatedAgent.id);
  assert.equal(demoListLeads(loggedInRecruit).length, 0);
  const adminCreatedSouthAgent = demoCreateAgent(admin, {
    full_name: "South Admin Recruit",
    email: "south.recruit@leadtrack.demo",
    team_id: DEMO_IDS.teamSouth,
    password: "RecruitPassword2!",
  });
  assert.equal(adminCreatedSouthAgent.team_id, DEMO_IDS.teamSouth);
  console.log("PASS [TC03]: DO created own-team agent (login OK, isolated); cross-DO & Agent blocked; Admin global OK");

  // TC12: Lead validation (missing name + valid/invalid Indian mobile numbers on create & update)
  const validPhones: Array<[string, string]> = [
    ["9876543210", "9876543210"],
    ["+91 98765-43210", "9876543210"],
    ["09876543210", "9876543210"],
    ["(+91) 78901 23456", "7890123456"],
    ["6123456789", "6123456789"],
  ];
  for (const [raw, expected] of validPhones) {
    const parsed = createLeadSchema.safeParse({
      full_name: "Valid Prospect",
      phone: raw,
      policy_type: "Term Life",
      estimated_premium: 50000,
    });
    assert(parsed.success, `Expected valid phone "${raw}" to pass createLeadSchema`);
    assert.equal(parsed.data.phone, expected, `Expected "${raw}" to normalize to "${expected}"`);
  }

  for (const badName of ["", "   ", "A"]) {
    const parsed = createLeadSchema.safeParse({
      full_name: badName,
      phone: "9876543210",
      policy_type: "Term Life",
      estimated_premium: 50000,
    });
    assert(!parsed.success, `Expected bad full_name "${badName}" to fail createLeadSchema`);
    assert(parsed.error.issues.some((i) => i.path[0] === "full_name"));
  }

  const invalidPhones = [
    "",
    "   ",
    "123",
    "98765",
    "abcdefghi",
    "98765abcde",
    "1234567890",
    "5123456789",
    "9876543210123",
    "+44 9876543210",
    "98765!@#$%",
  ];
  for (const badPhone of invalidPhones) {
    const createRes = createLeadSchema.safeParse({
      full_name: "Bad Phone Prospect",
      phone: badPhone,
      policy_type: "Term Life",
      estimated_premium: 50000,
    });
    assert(!createRes.success, `Expected invalid phone "${badPhone}" to fail createLeadSchema`);
    assert(
      createRes.error.issues.some((i) => i.path[0] === "phone"),
      `Expected phone field error for "${badPhone}"`
    );

    const updateRes = updateLeadSchema.safeParse({ phone: badPhone });
    assert(!updateRes.success, `Expected invalid phone "${badPhone}" to fail updateLeadSchema`);
    assert(
      updateRes.error.issues.some((i) => i.path[0] === "phone"),
      `Expected phone field error on update for "${badPhone}"`
    );
  }

  const partialNoPhone = updateLeadSchema.safeParse({ stage: "Contacted" });
  assert(partialNoPhone.success, "Partial update without phone must pass");
  const partialValidPhone = updateLeadSchema.safeParse({ phone: "+91 91234-56789" });
  assert(partialValidPhone.success && partialValidPhone.data.phone === "9123456789");
  const partialBadName = updateLeadSchema.safeParse({ full_name: "" });
  assert(!partialBadName.success && partialBadName.error.issues.some((i) => i.path[0] === "full_name"));
  console.log("PASS [TC12]: Name & Indian mobile validation passed (create + update, valid normalized, invalid rejected)");

  // TC13: Normalized duplicate mobile blocked per DO team without revealing another agent's data
  assert.equal(normalizePhoneNumber("+91 98101-55101"), "9810155101");
  assert.equal(normalizePhoneNumber("09810155101"), "9810155101");
  assert.equal(normalizePhoneNumber("98101 55101"), "9810155101");
  for (const variant of ["+91 98101-55101", "09810155101", "9810155101"]) {
    try {
      demoCreateLead(doNorth, {
        full_name: "Dup Test",
        phone: variant,
        policy_type: "Term Life",
        estimated_premium: 50000,
        stage: "New",
        source: "Referral",
        assigned_agent_id: DEMO_IDS.agentMeera,
      });
      throw new Error(`Expected 409 duplicate for ${variant}`);
    } catch (err) {
      assert(err instanceof AppError && err.status === 409 && err.code === "DUPLICATE_PHONE");
      assert(!/Rajeshwar|NorthStar|Annual term|Aarav/i.test(err.message), "Duplicate error leaked another agent's lead details!");
    }
  }
  // Updating another lead in the same team to a duplicate number must also fail with 409
  assert.throws(
    () =>
      demoUpdateLead(doNorth, "22222222-2222-4222-8222-000000000002", {
        phone: "09810155101",
      }),
    (err) => err instanceof AppError && err.status === 409 && err.code === "DUPLICATE_PHONE"
  );
  // Same mobile number in a DIFFERENT DO team MUST be allowed
  const southSamePhone = demoCreateLead(doSouth, {
    full_name: "South Independent Lead",
    phone: "9810155101",
    policy_type: "Health Insurance",
    estimated_premium: 60000,
    stage: "New",
    source: "Walk-in",
    assigned_agent_id: DEMO_IDS.agentAnanya,
  });
  assert.equal(southSamePhone.team_id, DEMO_IDS.teamSouth);
  demoDeleteLead(doSouth, southSamePhone.id);
  console.log("PASS [TC13]: Normalized duplicate phone blocked per DO team (409, zero leak); allowed in another DO team");

  // 7. Add lead + Edit lead + Stage history + Strict Issued Premium target calculation
  const month = getCurrentMonthKey();
  const beforeDash = demoGetDashboard(aarav, month);
  const createdLead = demoCreateLead(aarav, {
    full_name: "Test Prospect One",
    phone: "+91 98199 00001",
    policy_type: "Term Life",
    estimated_premium: 500000,
    issued_premium: 500000, // Attempt to sneak issued_premium on a 'New' lead!
    stage: "New",
    source: "Referral",
  });
  assert.equal(
    createdLead.issued_premium,
    0,
    "Non-issued lead MUST force issued_premium to 0"
  );
  const afterNewDash = demoGetDashboard(aarav, month);
  assert.equal(
    afterNewDash.target.actual_issued_premium,
    beforeDash.target.actual_issued_premium,
    "Actual premium MUST NOT increase for non-issued lead"
  );

  // Move to Proposal Submitted -> still 0 actual
  demoUpdateLead(aarav, createdLead.id, {
    stage: "Proposal Submitted",
    stage_note: "Proposal sent to underwriting",
  });
  const afterProposalDash = demoGetDashboard(aarav, month);
  assert.equal(
    afterProposalDash.target.actual_issued_premium,
    beforeDash.target.actual_issued_premium,
    "Actual premium MUST NOT increase for Proposal Submitted lead"
  );

  // Move to Policy Issued -> NOW counts!
  demoUpdateLead(aarav, createdLead.id, {
    stage: "Policy Issued",
    issued_premium: 300000,
    policy_number: "TEST-POL-001",
    stage_note: "Policy officially issued",
  });
  const afterIssuedDash = demoGetDashboard(aarav, month);
  assert.equal(
    afterIssuedDash.target.actual_issued_premium,
    beforeDash.target.actual_issued_premium + 300000,
    "Actual premium MUST increase by issued_premium once Policy Issued"
  );

  const detail = demoGetLeadDetail(aarav, createdLead.id);
  assert.equal(detail.history.length, 3, "Stage history should have 3 audit entries");
  console.log("PASS: Add/Edit lead, stage history (3 events), and strict issued-only target calculation");

  // Manual reassignment, ordinary stage change, note-only update & duplicate prevention
  const auditLead = demoCreateLead(doNorth, {
    full_name: "Audit Parity Prospect",
    phone: "+91 98188 77701",
    policy_type: "Term Life",
    estimated_premium: 80000,
    stage: "New",
    source: "Referral",
    assigned_agent_id: DEMO_IDS.agentAarav,
  });
  const afterCreateHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterCreateHist.length, 1);
  assert.equal(afterCreateHist[0]?.event_type, "stage_change");

  // 1) Note-only update -> exactly 1 'note' event (from_stage=null, to_stage=null)
  demoUpdateLead(doNorth, auditLead.id, { stage_note: "Called prospect, left voicemail" });
  const afterNoteHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterNoteHist.length, 2);
  assert.equal(afterNoteHist[0]?.event_type, "note");
  assert.equal(afterNoteHist[0]?.from_stage, null);
  assert.equal(afterNoteHist[0]?.to_stage, null);

  // 2) Ordinary stage change -> exactly 1 'stage_change' event (no reassignment)
  demoUpdateLead(doNorth, auditLead.id, { stage: "Contacted" });
  const afterStageHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterStageHist.length, 3);
  assert.equal(afterStageHist[0]?.event_type, "stage_change");
  assert.equal(afterStageHist[0]?.from_stage, "New");
  assert.equal(afterStageHist[0]?.to_stage, "Contacted");

  // 3) Manual reassignment (same stage) -> exactly 1 'reassignment' event (from_stage=null, to_stage=null)
  demoUpdateLead(doNorth, auditLead.id, { assigned_agent_id: DEMO_IDS.agentMeera });
  const afterReassignHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterReassignHist.length, 4);
  assert.equal(afterReassignHist[0]?.event_type, "reassignment");
  assert.equal(afterReassignHist[0]?.from_stage, null);
  assert.equal(afterReassignHist[0]?.to_stage, null);
  assert(afterReassignHist[0]?.note?.includes("Aarav Sharma to Meera Iyer"));

  // 4) No-op update (same owner & same stage) -> 0 new audit rows
  demoUpdateLead(doNorth, auditLead.id, { assigned_agent_id: DEMO_IDS.agentMeera, stage: "Contacted" });
  const afterNoopHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterNoopHist.length, 4, "No-op update must not create duplicate audit entries");

  // 5) Combined stage change + manual reassignment -> exactly 1 stage_change + 1 reassignment
  demoUpdateLead(doNorth, auditLead.id, { stage: "Met", assigned_agent_id: DEMO_IDS.agentAarav });
  const afterComboHist = demoGetLeadDetail(doNorth, auditLead.id).history;
  assert.equal(afterComboHist.length, 6);
  const newComboEvents = afterComboHist.slice(0, 2);
  assert.equal(newComboEvents.filter((e) => e.event_type === "stage_change").length, 1);
  assert.equal(newComboEvents.filter((e) => e.event_type === "reassignment").length, 1);
  // Prior history remains preserved (original create entry still present at bottom)
  assert.equal(afterComboHist[afterComboHist.length - 1]?.note, "Lead created");
  demoDeleteLead(doNorth, auditLead.id);
  console.log("PASS [Audit Parity]: manual reassignment, stage_change, note, no-op, and combined update produce zero duplicates");

  // 8. Meeting request creation & cross-DO block
  expectForbidden(
    () =>
      demoCreateMeeting(ananya, {
        lead_id: createdLead.id,
        requested_for: new Date(Date.now() + 86400000).toISOString(),
        agenda: "Attempt cross-DO meeting",
      }),
    "Agent South requesting meeting for Agent North's lead"
  );
  const mtg = demoCreateMeeting(aarav, {
    lead_id: createdLead.id,
    requested_for: new Date(Date.now() + 86400000).toISOString(),
    location: "Branch A",
    agenda: "Post-issuance review",
  });
  assert.equal(mtg.status, "pending");
  console.log("PASS: Meeting request flow & cross-DO protection");

  // TC18: Accept, decline with reason, reschedule with new date/time, visibility isolation
  const meeraCheck = verifyDemoCredentials("meera.iyer@leadtrack.demo", DEMO_PASSWORD);
  assert(!demoListMeetings(meeraCheck).some((m) => m.id === mtg.id), "TC18: A2 must not see A1 meeting");
  assert(!demoListMeetings(doSouth).some((m) => m.id === mtg.id), "TC18: DO-B must not see DO-A meeting");
  assert(demoListMeetings(doNorth).some((m) => m.id === mtg.id), "TC18: DO-A must see meeting");
  assert(demoListMeetings(admin).some((m) => m.id === mtg.id), "TC18: Admin must see meeting");

  // Accept (approve)
  const accepted = demoUpdateMeetingStatus(doNorth, mtg.id, "approved", "Confirmed for branch");
  assert.equal(accepted.status, "approved");

  // Reschedule requires valid new date/time
  assert.throws(
    () => demoUpdateMeetingStatus(doNorth, mtg.id, "rescheduled", "No time provided"),
    (err) => err instanceof AppError && err.status === 400
  );
  const newTimeIso = "2027-01-10T10:30:00.000Z";
  const resched = demoUpdateMeetingStatus(doNorth, mtg.id, "rescheduled", "DO traveling, moved to Jan 10", newTimeIso);
  assert.equal(resched.status, "rescheduled");
  assert.equal(resched.requested_for, newTimeIso);
  const a1SawResched = demoListMeetings(aarav).find((m) => m.id === mtg.id);
  assert.equal(a1SawResched?.status, "rescheduled");
  assert.equal(a1SawResched?.requested_for, newTimeIso);

  // Decline (reject) with reason
  const declined = demoUpdateMeetingStatus(doNorth, mtg.id, "rejected", "Prospect requested cancellation");
  assert.equal(declined.status, "rejected");
  const a1SawReject = demoListMeetings(aarav).find((m) => m.id === mtg.id);
  assert.equal(a1SawReject?.status, "rejected");
  assert.equal(a1SawReject?.do_notes, "Prospect requested cancellation");

  // Unauthorized reschedule/decline blocked
  expectForbidden(
    () => demoUpdateMeetingStatus(aarav, mtg.id, "rescheduled", "Agent self-reschedule", newTimeIso),
    "TC18: Agent rescheduling meeting"
  );
  expectForbidden(
    () => demoUpdateMeetingStatus(doSouth, mtg.id, "rescheduled", "Cross-DO reschedule", newTimeIso),
    "TC18: DO South rescheduling DO North meeting"
  );
  console.log("PASS [TC18]: Meeting approve, decline+reason, reschedule+new date/time, and strict isolation verified");

  // 9. TC04 & TC05: Deactivation (open session revoked, leads retained, login blocked) & Reassignment (same-DO, history preserved, new stage logged, cross-DO denied)
  expectForbidden(
    () =>
      demoDeactivateAndReassignAgent(
        doNorth,
        DEMO_IDS.agentKabir,
        DEMO_IDS.agentAnanya, // South agent!
        false
      ),
    "TC05: DO North reassigning agent leads to South DO agent"
  );

  const kabirAllBefore = demoListLeads(doNorth, { agentId: DEMO_IDS.agentKabir });
  const kabirOpenBefore = kabirAllBefore.filter(
    (l) => l.stage !== "Policy Issued" && l.stage !== "Lost"
  );
  const kabirClosedBefore = kabirAllBefore.filter(
    (l) => l.stage === "Policy Issued" || l.stage === "Lost"
  );
  assert(kabirOpenBefore.length > 0 && kabirClosedBefore.length > 0);
  // Snapshot pre-existing stage history on every open lead
  const historyBefore = new Map<string, string>();
  for (const lead of kabirOpenBefore) {
    const det = demoGetLeadDetail(doNorth, lead.id);
    historyBefore.set(
      lead.id,
      JSON.stringify(det.history.map((h) => ({ id: h.id, from: h.from_stage, to: h.to_stage, by: h.changed_by_name, at: h.created_at, note: h.note })))
    );
  }
  assert.notEqual(getDemoProfileById(DEMO_IDS.agentKabir), null, "Kabir active before deactivation");

  // Create a rescheduled meeting for Kabir to confirm 'rescheduled' meetings are reassigned too
  const kabirOpenSample = kabirOpenBefore[0]!;
  const kabirReschedMtg = demoCreateMeeting(
    verifyDemoCredentials("kabir.verma@leadtrack.demo", DEMO_PASSWORD),
    {
      lead_id: kabirOpenSample.id,
      requested_for: "2027-01-15T10:00:00.000Z",
      location: "Noida Office",
      agenda: "Kabir meeting to be rescheduled and reassigned",
    }
  );
  demoUpdateMeetingStatus(doNorth, kabirReschedMtg.id, "rescheduled", "Moved to Jan 15", "2027-01-15T11:30:00.000Z");

  const result = demoDeactivateAndReassignAgent(
    doNorth,
    DEMO_IDS.agentKabir,
    DEMO_IDS.agentMeera,
    false
  );
  assert.equal(result.reassigned_leads, kabirOpenBefore.length);
  // Rescheduled meeting must now belong to Meera
  const meeraMeetingsAfter = demoListMeetings(verifyDemoCredentials("meera.iyer@leadtrack.demo", DEMO_PASSWORD));
  const reassignedMtg = meeraMeetingsAfter.find((m) => m.id === kabirReschedMtg.id);
  assert(reassignedMtg, "Rescheduled meeting must be reassigned to Meera on agent deactivation");
  assert.equal(reassignedMtg.status, "rescheduled");
  // TC04: active session lookup returns null immediately; login rejected 403; closed leads retained
  assert.equal(getDemoProfileById(DEMO_IDS.agentKabir), null, "TC04: open session profile lookup must return null immediately");
  assert.throws(
    () => verifyDemoCredentials("kabir.verma@leadtrack.demo", DEMO_PASSWORD),
    (err) => err instanceof AppError && err.status === 403 && err.code === "ACCOUNT_DEACTIVATED"
  );
  const profilesAfter = demoListProfiles(admin);
  assert.equal(profilesAfter.find((p) => p.id === DEMO_IDS.agentKabir)?.is_active, false);
  for (const closedLead of kabirClosedBefore) {
    const det = demoGetLeadDetail(doNorth, closedLead.id);
    assert.equal(det.lead.assigned_agent_id, DEMO_IDS.agentKabir, "TC04: closed lead must be retained");
  }
  console.log(
    `PASS [TC04]: Kabir deactivated (open session invalidated, login=403, ${kabirClosedBefore.length} closed lead(s) retained, rescheduled meeting moved)`
  );

  // TC05: All reassigned leads belong to Meera, prior history rows untouched, reassignment row added (NOT as stage change), new stage change logged
  const meera = verifyDemoCredentials("meera.iyer@leadtrack.demo", DEMO_PASSWORD);
  for (const lead of kabirOpenBefore) {
    const det = demoGetLeadDetail(meera, lead.id);
    assert.equal(det.lead.assigned_agent_id, DEMO_IDS.agentMeera);
    const prevRows = JSON.parse(historyBefore.get(lead.id)!) as Array<{ id: string; from: string | null; to: string | null; by: string; at: string; note: string | null }>;
    for (const prev of prevRows) {
      const match = det.history.find((h) => h.id === prev.id);
      assert(match, "TC05: previous stage history record was lost!");
      assert.equal(match.from_stage, prev.from);
      assert.equal(match.to_stage, prev.to);
      assert.equal(match.changed_by_name, prev.by);
      assert.equal(match.created_at, prev.at);
      assert.equal(match.note, prev.note);
    }
    const reassignEntry = det.history.find((h) => h.note?.includes("reassigned from Kabir Verma to Meera Iyer"));
    assert(reassignEntry, "TC05: reassignment audit row missing");
    assert.equal(reassignEntry.event_type, "reassignment", "Reassignment must use event_type='reassignment'");
    assert.equal(reassignEntry.from_stage, null, "Reassignment must not falsely record from_stage");
    assert.equal(reassignEntry.to_stage, null, "Reassignment must not falsely record to_stage");
  }
  const reassignedSample = kabirOpenBefore[0]!;
  const beforeMeeraCount = demoGetLeadDetail(meera, reassignedSample.id).history.length;
  demoUpdateLead(meera, reassignedSample.id, { stage: "Met", stage_note: "Meera follow-up after reassignment" });
  const afterMeeraDet = demoGetLeadDetail(meera, reassignedSample.id);
  assert.equal(afterMeeraDet.history.length, beforeMeeraCount + 1);
  assert.equal(afterMeeraDet.history[0]?.event_type, "stage_change");
  assert.equal(afterMeeraDet.history[0]?.changed_by_name, "Meera Iyer");
  assert.equal(afterMeeraDet.history[0]?.to_stage, "Met");
  console.log(
    `PASS [TC05]: ${result.reassigned_leads} open lead(s) moved to Meera, prior history untouched, reassignment logged as event_type='reassignment' (not stage change), new stage change recorded`
  );

  // TC19: Policy-count achievement percentage (1 issued / 4 target = 25%) separate from premium %
  assert.equal(computeAchievementPct(1, 4), 25);
  assert.equal(computeAchievementPct(0, 0), 0);
  const tc19Target = computeTargetVsActual(
    [
      {
        id: "tc19-1",
        team_id: DEMO_IDS.teamNorth,
        assigned_agent_id: DEMO_IDS.agentAarav,
        full_name: "Issued One",
        email: null,
        phone: "+91 90001 00001",
        company: null,
        policy_type: "Term Life",
        estimated_premium: 100000,
        issued_premium: 100000,
        policy_number: "P-1",
        stage: "Policy Issued",
        source: "Referral",
        notes: null,
        next_follow_up: null,
        last_activity_at: "2026-12-10T10:00:00.000Z",
        created_by: DEMO_IDS.agentAarav,
        created_at: "2026-12-01T10:00:00.000Z",
        updated_at: "2026-12-10T10:00:00.000Z",
      },
      {
        id: "tc19-2",
        team_id: DEMO_IDS.teamNorth,
        assigned_agent_id: DEMO_IDS.agentAarav,
        full_name: "Proposal Only",
        email: null,
        phone: "+91 90001 00002",
        company: null,
        policy_type: "Term Life",
        estimated_premium: 900000,
        issued_premium: 0,
        policy_number: null,
        stage: "Proposal Submitted",
        source: "Referral",
        notes: null,
        next_follow_up: null,
        last_activity_at: "2026-12-10T10:00:00.000Z",
        created_by: DEMO_IDS.agentAarav,
        created_at: "2026-12-01T10:00:00.000Z",
        updated_at: "2026-12-10T10:00:00.000Z",
      },
    ],
    [
      {
        id: "tgt-tc19",
        team_id: DEMO_IDS.teamNorth,
        agent_id: DEMO_IDS.agentAarav,
        month: "2026-12",
        target_premium: 200000,
        target_policies: 4,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ],
    aarav,
    "2026-12"
  );
  assert.equal(tc19Target.issued_policies, 1);
  assert.equal(tc19Target.target_policies, 4);
  assert.equal(tc19Target.policy_achievement_pct, 25, "1 / 4 policies must equal 25%");
  assert.equal(tc19Target.achievement_pct, 50, "₹1L / ₹2L premium must remain 50%");
  console.log("PASS [TC19]: policy_achievement_pct=25% (1/4) while premium achievement_pct=50% (₹1L/₹2L)");

  // TC22: Asia/Kolkata (IST, UTC+05:30) month boundary checks (especially 00:00–05:29 IST on 1st)
  assert.equal(getIstMonthKey("2026-11-30T18:29:59.000Z"), "2026-11"); // 2026-11-30 23:59:59 IST
  assert.equal(getIstMonthKey("2026-11-30T18:30:00.000Z"), "2026-12"); // 2026-12-01 00:00:00 IST
  assert.equal(getIstMonthKey("2026-11-30T23:59:00.000Z"), "2026-12"); // 2026-12-01 05:29:00 IST
  assert.equal(getIstMonthKey("2026-12-31T18:30:00.000Z"), "2027-01"); // 2027-01-01 00:00:00 IST (year rollover!)
  const midnightIstLead = [
    {
      id: "tc22-1",
      team_id: DEMO_IDS.teamNorth,
      assigned_agent_id: DEMO_IDS.agentAarav,
      full_name: "Midnight IST Policy",
      email: null,
      phone: "+91 90002 00001",
      company: null,
      policy_type: "Term Life",
      estimated_premium: 150000,
      issued_premium: 150000,
      policy_number: "IST-001",
      stage: "Policy Issued" as const,
      source: "Referral",
      notes: null,
      next_follow_up: null,
      // 2026-12-01 01:00:00 IST (still 2026-11-30 19:30:00 UTC!)
      last_activity_at: "2026-11-30T19:30:00.000Z",
      created_by: DEMO_IDS.agentAarav,
      created_at: "2026-11-30T19:30:00.000Z",
      updated_at: "2026-11-30T19:30:00.000Z",
    },
  ];
  const novIst = computeTargetVsActual(midnightIstLead, [], aarav, "2026-11");
  const decIst = computeTargetVsActual(midnightIstLead, [], aarav, "2026-12");
  assert.equal(novIst.issued_policies, 0, "01:00 IST on Dec 1 must NOT count in Nov");
  assert.equal(decIst.issued_policies, 1, "01:00 IST on Dec 1 MUST count in Dec");
  assert.equal(decIst.actual_issued_premium, 150000);
  console.log("PASS [TC22]: Asia/Kolkata (IST) month boundary verified (00:00–05:29 IST & year rollover)");

  // TC21: All 7 filters individually, combined, totals parity, and role isolation
  resetDemoDatabase();
  const byTeamNorth = demoListLeads(admin, { teamId: DEMO_IDS.teamNorth });
  const byTeamSouth = demoListLeads(admin, { teamId: DEMO_IDS.teamSouth });
  assert.equal(byTeamNorth.length, 10);
  assert.equal(byTeamSouth.length, 8);

  const byAgent = demoListLeads(admin, { agentId: DEMO_IDS.agentAnanya });
  assert.equal(byAgent.length, 4);
  assert(byAgent.every((l) => l.assigned_agent_id === DEMO_IDS.agentAnanya));

  const byStage = demoListLeads(admin, { stage: "Policy Issued" });
  assert(byStage.length > 0 && byStage.every((l) => l.stage === "Policy Issued"));

  const byProduct = demoListLeads(admin, { product: "Term Life" });
  assert(byProduct.length > 0 && byProduct.every((l) => l.policy_type === "Term Life"));

  const bySource = demoListLeads(admin, { source: "Referral" });
  assert(bySource.length > 0 && bySource.every((l) => l.source === "Referral"));

  const byArea = demoListLeads(admin, { area: "connaught place" }); // case-insensitive
  assert.equal(byArea.length, 3);
  assert(byArea.every((l) => l.area === "Connaught Place"));

  const sampleIssued = byArea.find((l) => l.stage === "Policy Issued")!;
  const sampleIstDate = getIstDateKey(sampleIssued.last_activity_at);
  const byDate = demoListLeads(admin, { dateFrom: sampleIstDate, dateTo: sampleIstDate });
  assert(byDate.some((l) => l.id === sampleIssued.id));
  assert(byDate.every((l) => getIstDateKey(l.last_activity_at) === sampleIstDate));

  // Combined all-7-filter query round-trip
  const comboFilters = parseLeadFiltersFromParams(
    buildLeadFilterSearchParams({
      teamId: DEMO_IDS.teamNorth,
      agentId: DEMO_IDS.agentAarav,
      stage: "Policy Issued",
      product: "Term Life",
      source: "Corporate Seminar",
      area: "Connaught Place",
      dateFrom: sampleIstDate,
      dateTo: sampleIstDate,
    })
  );
  const comboLeads = demoListLeads(admin, comboFilters);
  assert.equal(comboLeads.length, 1);
  assert.equal(comboLeads[0]?.full_name, "Rajeshwar Singh");
  const comboTotals = computeFilteredLeadTotals(comboLeads);
  assert.equal(comboTotals.total_count, 1);
  assert.equal(comboTotals.issued_count, 1);
  assert.equal(comboTotals.issued_premium_sum, 185000);

  // Role isolation on new filters
  assert.equal(demoListLeads(doNorth, { area: "Indiranagar" }).length, 0); // South area hidden from North DO
  assert.equal(demoListLeads(aarav, { product: "Term Life" }).length, 1); // Only Aarav's own Term Life lead
  expectForbidden(
    () => demoListLeads(doNorth, { teamId: DEMO_IDS.teamSouth }),
    "TC21: DO North filtering by DO South team"
  );
  expectForbidden(
    () => demoListLeads(aarav, { agentId: DEMO_IDS.agentMeera }),
    "TC21: Agent viewing another agent's leads"
  );
  console.log("PASS [TC21]: All 7 filters (Date, DO, Agent, Stage, Product, Source, Area), combined query, totals & isolation verified");

  // Reset demo DB cleanly after tests
  resetDemoDatabase();
  console.log("\nALL CHECKS PASSED! Demo database reset to clean initial seed.");
}

run().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
