/**
 * LeadTrack CRM - Live Supabase Seeder
 * Usage:
 *   Ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in .env.local
 *   Run: npm run seed:supabase
 *
 * This script uses the SERVER-ONLY service role key to provision Auth users
 * (with email_confirm: true, no public signup needed) and seed teams, profiles,
 * 18 realistic leads, stage history, monthly targets, and meeting requests.
 */
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demoPassword = process.env.SEED_DEFAULT_PASSWORD || "LeadTrack@2026";

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEAM_NORTH = "11111111-1111-4111-8111-111111111101";
const TEAM_SOUTH = "11111111-1111-4111-8111-111111111102";

const USERS = [
  { email: "admin@leadtrack.demo", full_name: "Siddharth Malhotra", role: "master_admin", team_id: null, phone: "+91 98100 00001" },
  { email: "priya.nair@leadtrack.demo", full_name: "Priya Nair", role: "do", team_id: TEAM_NORTH, phone: "+91 98100 10011" },
  { email: "rohan.kulkarni@leadtrack.demo", full_name: "Rohan Kulkarni", role: "do", team_id: TEAM_SOUTH, phone: "+91 98450 20012" },
  { email: "aarav.sharma@leadtrack.demo", full_name: "Aarav Sharma", role: "agent", team_id: TEAM_NORTH, phone: "+91 98111 30021" },
  { email: "meera.iyer@leadtrack.demo", full_name: "Meera Iyer", role: "agent", team_id: TEAM_NORTH, phone: "+91 98111 30022" },
  { email: "kabir.verma@leadtrack.demo", full_name: "Kabir Verma", role: "agent", team_id: TEAM_NORTH, phone: "+91 98111 30023" },
  { email: "ananya.rao@leadtrack.demo", full_name: "Ananya Rao", role: "agent", team_id: TEAM_SOUTH, phone: "+91 98451 40024" },
  { email: "vikram.menon@leadtrack.demo", full_name: "Vikram Menon", role: "agent", team_id: TEAM_SOUTH, phone: "+91 98451 40025" },
];

function daysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString();
}

function monthKey(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function ensureAuthUser(u) {
  const { data: listData } = await supabase.auth.admin.listUsers();
  const existing = listData?.users?.find((x) => x.email?.toLowerCase() === u.email.toLowerCase());
  if (existing) return existing.id;

  const { data, error } = await supabase.auth.admin.createUser({
    email: u.email,
    password: demoPassword,
    email_confirm: true,
    user_metadata: { full_name: u.full_name },
  });
  if (error || !data.user) throw new Error(`Failed creating ${u.email}: ${error?.message}`);
  return data.user.id;
}

async function main() {
  console.log("Seeding teams...");
  await supabase.from("teams").upsert([
    { id: TEAM_NORTH, name: "Emerald North Division", region: "North & NCR" },
    { id: TEAM_SOUTH, name: "Apex South Division", region: "South & Bengaluru" },
  ]);

  console.log("Provisioning Auth users & profiles...");
  const idByEmail = {};
  for (const u of USERS) {
    const id = await ensureAuthUser(u);
    idByEmail[u.email] = id;
    const { error } = await supabase.from("profiles").upsert({
      id,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      team_id: u.team_id,
      phone: u.phone,
      is_active: true,
    });
    if (error) throw error;
    console.log(`  - ${u.role}: ${u.email}`);
  }

  const aarav = idByEmail["aarav.sharma@leadtrack.demo"];
  const meera = idByEmail["meera.iyer@leadtrack.demo"];
  const kabir = idByEmail["kabir.verma@leadtrack.demo"];
  const ananya = idByEmail["ananya.rao@leadtrack.demo"];
  const vikram = idByEmail["vikram.menon@leadtrack.demo"];

  const leadsData = [
    { full_name: "Rajeshwar Singh", phone: "+91 98101 55101", company: "NorthStar Infra", area: "Connaught Place", team_id: TEAM_NORTH, assigned_agent_id: aarav, policy_type: "Term Life", estimated_premium: 185000, issued_premium: 185000, policy_number: "LT-N-2026-8801", stage: "Policy Issued", source: "Corporate Seminar" },
    { full_name: "Neha Kapoor", phone: "+91 98101 55102", company: "Kapoor Design Studio", area: "South Delhi", team_id: TEAM_NORTH, assigned_agent_id: aarav, policy_type: "Health Insurance", estimated_premium: 95000, issued_premium: 0, stage: "Proposal Submitted", source: "Referral" },
    { full_name: "Devendra Joshi", phone: "+91 98101 55103", company: "Meridian Logistics", area: "Connaught Place", team_id: TEAM_NORTH, assigned_agent_id: aarav, policy_type: "Retirement Annuity", estimated_premium: 240000, issued_premium: 0, stage: "DO Meeting", source: "Existing Client" },
    { full_name: "Sonal Bhatia", phone: "+91 98101 55104", company: "BrightPath EdTech", area: "Noida", team_id: TEAM_NORTH, assigned_agent_id: aarav, policy_type: "Child Education", estimated_premium: 120000, issued_premium: 0, stage: "Canvassing", source: "Digital Campaign" },
    { full_name: "Arvind Aggarwal", phone: "+91 98102 55105", company: "Aggarwal Textiles", area: "Gurgaon", team_id: TEAM_NORTH, assigned_agent_id: meera, policy_type: "Whole Life", estimated_premium: 210000, issued_premium: 210000, policy_number: "LT-N-2026-8744", stage: "Policy Issued", source: "Referral" },
    { full_name: "Kavita Deshmukh", phone: "+91 98102 55106", company: "Crest Diagnostics", area: "Noida", team_id: TEAM_NORTH, assigned_agent_id: meera, policy_type: "Endowment Plan", estimated_premium: 145000, issued_premium: 0, stage: "Met", source: "Walk-in" },
    { full_name: "Harshvardhan Gill", phone: "+91 98102 55107", company: "Gill Motors", area: "Gurgaon", team_id: TEAM_NORTH, assigned_agent_id: meera, policy_type: "Term Life", estimated_premium: 110000, issued_premium: 0, stage: "Lost", source: "Cold Call" },
    { full_name: "Pooja Tiwari", phone: "+91 98103 55108", company: "Civic Co-op Bank", area: "South Delhi", team_id: TEAM_NORTH, assigned_agent_id: kabir, policy_type: "Child Education", estimated_premium: 130000, issued_premium: 0, stage: "Contacted", source: "Referral" },
    { full_name: "Nikhil Tandon", phone: "+91 98103 55109", company: "Tandon Legal LLP", area: "Connaught Place", team_id: TEAM_NORTH, assigned_agent_id: kabir, policy_type: "Retirement Annuity", estimated_premium: 175000, issued_premium: 175000, policy_number: "LT-N-2026-8512", stage: "Policy Issued", source: "Corporate Seminar" },
    { full_name: "Ritika Bansal", phone: "+91 98103 55110", company: "Bansal Exports", area: "Noida", team_id: TEAM_NORTH, assigned_agent_id: kabir, policy_type: "Health Insurance", estimated_premium: 82000, issued_premium: 0, stage: "New", source: "Digital Campaign" },
    { full_name: "Karthik Subramanian", phone: "+91 98452 66111", company: "Kaveri Cloud Labs", area: "Indiranagar", team_id: TEAM_SOUTH, assigned_agent_id: ananya, policy_type: "Term Life", estimated_premium: 260000, issued_premium: 260000, policy_number: "LT-S-2026-9102", stage: "Policy Issued", source: "Corporate Seminar" },
    { full_name: "Divya Krishnan", phone: "+91 98452 66112", company: "Deccan BioSystems", area: "MG Road", team_id: TEAM_SOUTH, assigned_agent_id: ananya, policy_type: "Whole Life", estimated_premium: 195000, issued_premium: 0, stage: "DO Meeting", source: "Referral" },
    { full_name: "Prakash Shetty", phone: "+91 98452 66113", company: "Shetty Hospitality", area: "MG Road", team_id: TEAM_SOUTH, assigned_agent_id: ananya, policy_type: "Endowment Plan", estimated_premium: 160000, issued_premium: 0, stage: "Proposal Submitted", source: "Existing Client" },
    { full_name: "Sujatha Reddy", phone: "+91 98452 66114", company: "Malabar Foods", area: "Koramangala", team_id: TEAM_SOUTH, assigned_agent_id: ananya, policy_type: "Health Insurance", estimated_premium: 78000, issued_premium: 0, stage: "Met", source: "Walk-in" },
    { full_name: "Manoj Pillai", phone: "+91 98453 66115", company: "Southern Freight", area: "Indiranagar", team_id: TEAM_SOUTH, assigned_agent_id: vikram, policy_type: "Retirement Annuity", estimated_premium: 225000, issued_premium: 225000, policy_number: "LT-S-2026-9040", stage: "Policy Issued", source: "Referral" },
    { full_name: "Lakshmi Narayanan", phone: "+91 98453 66116", company: "Verge Analytics", area: "Koramangala", team_id: TEAM_SOUTH, assigned_agent_id: vikram, policy_type: "Child Education", estimated_premium: 140000, issued_premium: 0, stage: "Canvassing", source: "Digital Campaign" },
    { full_name: "Ramesh Gowda", phone: "+91 98453 66117", company: "Gowda Constructions", area: "Whitefield", team_id: TEAM_SOUTH, assigned_agent_id: vikram, policy_type: "Term Life", estimated_premium: 150000, issued_premium: 150000, policy_number: "LT-S-2026-8410", stage: "Policy Issued", source: "Existing Client" },
    { full_name: "Swathi Hegde", phone: "+91 98453 66118", company: "Hegde Realty", area: "Indiranagar", team_id: TEAM_SOUTH, assigned_agent_id: vikram, policy_type: "Endowment Plan", estimated_premium: 105000, issued_premium: 0, stage: "New", source: "Referral" },
  ];

  console.log("Checking existing leads...");
  const { count } = await supabase.from("leads").select("*", { count: "exact", head: true });
  if (!count || count === 0) {
    console.log("Inserting 18 realistic leads...");
    const { data: insertedLeads, error: lErr } = await supabase
      .from("leads")
      .insert(leadsData)
      .select("*");
    if (lErr) throw lErr;

    // Seed sample stale activity dates using service role (note: disable trigger would be ideal in SQL if desired)
    const doMeetingLead = insertedLeads.find((l) => l.full_name === "Devendra Joshi");
    if (doMeetingLead) {
      await supabase.from("meeting_requests").insert({
        lead_id: doMeetingLead.id,
        team_id: TEAM_NORTH,
        agent_id: aarav,
        do_id: idByEmail["priya.nair@leadtrack.demo"],
        requested_for: daysAgo(-2),
        location: "Connaught Place Branch, Room B",
        agenda: "Walk through retirement annuity payout tiers and tax benefits.",
        status: "pending",
      });
    }
  } else {
    console.log(`Leads already seeded (${count} rows). Skipping duplicate insert.`);
  }

  const m = monthKey(0);
  console.log(`Seeding monthly targets for ${m}...`);
  await supabase.from("monthly_targets").upsert([
    { team_id: TEAM_NORTH, agent_id: null, month: m, target_premium: 650000, target_policies: 4 },
    { team_id: TEAM_SOUTH, agent_id: null, month: m, target_premium: 600000, target_policies: 4 },
  ]);

  console.log("Seed complete! Default password for all demo users:", demoPassword);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
