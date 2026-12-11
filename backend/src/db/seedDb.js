const bcrypt = require('bcryptjs');
const { getConnection } = require('../config/db');

// Helper: idempotent option lookup/insert
async function ensureDropdownOption(conn, { firmId = null, categoryKey, optionValue, optionLabel, colorHex = '#64748b', sortOrder = 0, isDefault = 0 }) {
  const [existing] = await conn.execute(
    `SELECT id FROM dropdown_options
     WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?)
       AND category_key = ? AND option_value = ?
     LIMIT 1`,
    [firmId, firmId, categoryKey, optionValue]
  );
  if (existing.length) return existing[0].id;

  const [res] = await conn.execute(
    `INSERT INTO dropdown_options (firm_id, category_key, option_value, option_label, color_hex, sort_order, is_active, is_default)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [firmId, categoryKey, optionValue, optionLabel, colorHex, sortOrder, isDefault]
  );
  return res.insertId;
}

async function seedDb() {
  const conn = await getConnection();
  try {
    console.log('[DB Seed] Starting idempotent seed for firmflow_ai...');
    await conn.beginTransaction();

    // 1. Countries
    const countries = [
      ['IN', 'India', '+91', 'INR'],
      ['US', 'United States', '+1', 'USD'],
      ['GB', 'United Kingdom', '+44', 'GBP'],
      ['AE', 'United Arab Emirates', '+971', 'AED'],
      ['DE', 'Germany', '+49', 'EUR'],
    ];
    for (const [code, name, phoneCode, defCurr] of countries) {
      await conn.execute(
        `INSERT IGNORE INTO countries (code, name, phone_code, default_currency_code, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [code, name, phoneCode, defCurr]
      );
    }

    // 2. Currencies
    const currencies = [
      ['INR', 'Indian Rupee', '₹', 2],
      ['USD', 'US Dollar', '$', 2],
      ['GBP', 'British Pound', '£', 2],
      ['AED', 'UAE Dirham', 'د.إ', 2],
      ['EUR', 'Euro', '€', 2],
    ];
    for (const [code, name, symbol, dec] of currencies) {
      await conn.execute(
        `INSERT IGNORE INTO currencies (code, name, symbol, decimal_places, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [code, name, symbol, dec]
      );
    }

    // 3. Demonstration Exchange Rates (Global baseline: USD base pairs, is_demo_rate = 1)
    const demoRates = [
      ['USD', 'INR', 84.000000],
      ['USD', 'GBP', 0.790000],
      ['USD', 'AED', 3.672500],
      ['USD', 'EUR', 0.920000],
      ['EUR', 'INR', 91.304348],
      ['GBP', 'INR', 106.329114],
      ['AED', 'INR', 22.872703],
      ['GBP', 'EUR', 1.164557],
      ['AED', 'EUR', 0.250511],
      ['GBP', 'USD', 1.265823],
      ['EUR', 'USD', 1.086957],
      ['AED', 'USD', 0.272294],
      ['INR', 'USD', 0.011905],
    ];
    for (const [fromC, toC, rate] of demoRates) {
      const [exists] = await conn.execute(
        `SELECT id FROM exchange_rates WHERE firm_id IS NULL AND from_currency = ? AND to_currency = ? LIMIT 1`,
        [fromC, toC]
      );
      if (!exists.length) {
        await conn.execute(
          `INSERT INTO exchange_rates (firm_id, from_currency, to_currency, rate, is_demo_rate, effective_date)
           VALUES (NULL, ?, ?, ?, 1, '2026-12-01')`,
          [fromC, toC, rate]
        );
      }
    }

    // 4. Three Independent Demo Firms
    const firmsData = [
      {
        name: 'ApexCloud Technologies Pvt. Ltd.',
        slug: 'apexcloud-india',
        country_code: 'IN',
        base_currency_code: 'INR',
        industry: 'Cloud & SaaS Consulting',
        email: 'hello@apexcloud.in',
        phone: '+91-80-4123-8900',
        address: 'Indiranagar 100ft Road, Bengaluru, Karnataka, India',
        plan_tier: 'enterprise',
        max_users: 50,
      },
      {
        name: 'NorthStar Growth Partners LLC',
        slug: 'northstar-usa',
        country_code: 'US',
        base_currency_code: 'USD',
        industry: 'B2B Revenue Advisory',
        email: 'contact@northstar.us',
        phone: '+1-415-890-2311',
        address: '548 Market St, San Francisco, CA, USA',
        plan_tier: 'growth',
        max_users: 25,
      },
      {
        name: 'EuroBridge Advisory GmbH',
        slug: 'eurobridge-de',
        country_code: 'DE',
        base_currency_code: 'EUR',
        industry: 'Cross-Border FinTech Advisory',
        email: 'info@eurobridge.de',
        phone: '+49-30-9018-4420',
        address: 'Friedrichstrasse 114A, Berlin, Germany',
        plan_tier: 'growth',
        max_users: 25,
      },
    ];

    const firmIds = {};
    for (const f of firmsData) {
      const [existingFirm] = await conn.execute('SELECT id FROM firms WHERE slug = ? LIMIT 1', [f.slug]);
      if (existingFirm.length) {
        firmIds[f.slug] = existingFirm[0].id;
      } else {
        const [ins] = await conn.execute(
          `INSERT INTO firms (name, slug, country_code, base_currency_code, industry, email, phone, address, plan_tier, max_users, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [f.name, f.slug, f.country_code, f.base_currency_code, f.industry, f.email, f.phone, f.address, f.plan_tier, f.max_users]
        );
        firmIds[f.slug] = ins.insertId;
      }
    }

    // 5. Demo Users across all 4 roles
    const demoPasswordHash = await bcrypt.hash('Demo@12345', 10);
    const usersSpec = [
      { firmSlug: null, fullName: 'Aarav Mehta (Super App Admin)', email: 'superadmin@firmflow.ai', role: 'super_app_admin', jobTitle: 'Platform Architect', tz: 'Asia/Kolkata' },
      // Firm 1: ApexCloud India
      { firmSlug: 'apexcloud-india', fullName: 'Priya Nair', email: 'admin@apexcloud.in', role: 'firm_admin', jobTitle: 'VP of Operations', tz: 'Asia/Kolkata' },
      { firmSlug: 'apexcloud-india', fullName: 'Rohan Kulkarni', email: 'manager@apexcloud.in', role: 'manager', jobTitle: 'Sales Manager', tz: 'Asia/Kolkata' },
      { firmSlug: 'apexcloud-india', fullName: 'Ananya Verma', email: 'user@apexcloud.in', role: 'team_user', jobTitle: 'Account Executive', tz: 'Asia/Kolkata' },
      // Firm 2: NorthStar USA
      { firmSlug: 'northstar-usa', fullName: 'Elena Vance', email: 'admin@northstar.us', role: 'firm_admin', jobTitle: 'Managing Partner', tz: 'America/Los_Angeles' },
      { firmSlug: 'northstar-usa', fullName: 'Marcus Reid', email: 'manager@northstar.us', role: 'manager', jobTitle: 'Regional Sales Director', tz: 'America/New_York' },
      { firmSlug: 'northstar-usa', fullName: 'Chloe Bennett', email: 'user@northstar.us', role: 'team_user', jobTitle: 'Business Development Rep', tz: 'America/New_York' },
      // Firm 3: EuroBridge DE
      { firmSlug: 'eurobridge-de', fullName: 'Lukas Weber', email: 'admin@eurobridge.de', role: 'firm_admin', jobTitle: 'Geschäftsführer', tz: 'Europe/Berlin' },
      { firmSlug: 'eurobridge-de', fullName: 'Hannah Richter', email: 'manager@eurobridge.de', role: 'manager', jobTitle: 'Head of Client Success', tz: 'Europe/Berlin' },
      { firmSlug: 'eurobridge-de', fullName: 'Jonas Becker', email: 'user@eurobridge.de', role: 'team_user', jobTitle: 'Senior Consultant', tz: 'Europe/Berlin' },
    ];

    const userMap = {};
    for (const u of usersSpec) {
      const fId = u.firmSlug ? firmIds[u.firmSlug] : null;
      const [existingUser] = await conn.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [u.email]);
      if (existingUser.length) {
        userMap[u.email] = existingUser[0].id;
      } else {
        const [ins] = await conn.execute(
          `INSERT INTO users (firm_id, full_name, email, password_hash, role, job_title, timezone, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
          [fId, u.fullName, u.email, demoPasswordHash, u.role, u.jobTitle, u.tz]
        );
        userMap[u.email] = ins.insertId;
      }
    }

    // 6. Dropdown Categories & Options
    const categories = [
      ['customer_industry', 'Customer Industry', 'Industry sectors for customer accounts'],
      ['customer_status', 'Customer Status', 'Lifecycle status for customer accounts'],
      ['contact_status', 'Contact Status', 'Engagement status for contacts'],
      ['lead_source', 'Lead Source', 'Origin channels for incoming leads'],
      ['lead_status', 'Lead Status', 'Qualification stage of leads'],
      ['lead_priority', 'Lead Priority', 'Urgency priority for leads'],
      ['task_priority', 'Task Priority', 'Priority levels for CRM tasks'],
      ['task_status', 'Task Status', 'Execution states for tasks'],
      ['task_type', 'Task Type', 'Activity categories for tasks'],
      ['deal_lost_reason', 'Deal Lost Reason', 'Structured reasons when deals are marked lost'],
    ];
    for (const [key, label, desc] of categories) {
      await conn.execute(
        `INSERT IGNORE INTO dropdown_categories (category_key, label, description, is_system)
         VALUES (?, ?, ?, 1)`,
        [key, label, desc]
      );
    }

    const optSpecs = [
      // customer_industry
      ['customer_industry', 'saas', 'SaaS & Cloud', '#3b82f6', 1, 1],
      ['customer_industry', 'fintech', 'FinTech & Banking', '#10b981', 2, 0],
      ['customer_industry', 'manufacturing', 'Manufacturing', '#f59e0b', 3, 0],
      ['customer_industry', 'healthcare', 'Healthcare & BioTech', '#ec4899', 4, 0],
      ['customer_industry', 'retail', 'E-Commerce & Retail', '#8b5cf6', 5, 0],
      // customer_status
      ['customer_status', 'active', 'Active', '#10b981', 1, 1],
      ['customer_status', 'onboarding', 'Onboarding', '#3b82f6', 2, 0],
      ['customer_status', 'at_risk', 'At Risk', '#ef4444', 3, 0],
      ['customer_status', 'inactive', 'Inactive', '#64748b', 4, 0],
      // contact_status
      ['contact_status', 'active', 'Active', '#10b981', 1, 1],
      ['contact_status', 'decision_maker', 'Decision Maker', '#6366f1', 2, 0],
      ['contact_status', 'do_not_contact', 'Do Not Contact', '#ef4444', 3, 0],
      // lead_source
      ['lead_source', 'website', 'Website Inbound', '#3b82f6', 1, 1],
      ['lead_source', 'referral', 'Partner Referral', '#10b981', 2, 0],
      ['lead_source', 'linkedin', 'LinkedIn Outreach', '#0ea5e9', 3, 0],
      ['lead_source', 'event', 'Trade Show / Event', '#f59e0b', 4, 0],
      ['lead_source', 'cold_call', 'Outbound Call', '#8b5cf6', 5, 0],
      // lead_status
      ['lead_status', 'new', 'New', '#3b82f6', 1, 1],
      ['lead_status', 'contacted', 'Contacted', '#0ea5e9', 2, 0],
      ['lead_status', 'qualified', 'Qualified', '#10b981', 3, 0],
      ['lead_status', 'nurturing', 'Nurturing', '#f59e0b', 4, 0],
      ['lead_status', 'unqualified', 'Unqualified', '#64748b', 5, 0],
      // lead_priority
      ['lead_priority', 'high', 'High', '#ef4444', 1, 0],
      ['lead_priority', 'medium', 'Medium', '#f59e0b', 2, 1],
      ['lead_priority', 'low', 'Low', '#64748b', 3, 0],
      // task_priority
      ['task_priority', 'urgent', 'Urgent', '#dc2626', 1, 0],
      ['task_priority', 'high', 'High', '#f97316', 2, 0],
      ['task_priority', 'medium', 'Medium', '#3b82f6', 3, 1],
      ['task_priority', 'low', 'Low', '#64748b', 4, 0],
      // task_status
      ['task_status', 'pending', 'Pending', '#f59e0b', 1, 1],
      ['task_status', 'in_progress', 'In Progress', '#3b82f6', 2, 0],
      ['task_status', 'completed', 'Completed', '#10b981', 3, 0],
      ['task_status', 'deferred', 'Deferred', '#64748b', 4, 0],
      // task_type
      ['task_type', 'call', 'Follow-up Call', '#3b82f6', 1, 1],
      ['task_type', 'email', 'Send Proposal / Email', '#6366f1', 2, 0],
      ['task_type', 'meeting', 'Discovery Meeting', '#10b981', 3, 0],
      ['task_type', 'demo', 'Product Demo', '#8b5cf6', 4, 0],
      // deal_lost_reason
      ['deal_lost_reason', 'budget', 'Budget Constraints', '#ef4444', 1, 1],
      ['deal_lost_reason', 'competitor', 'Lost to Competitor', '#f97316', 2, 0],
      ['deal_lost_reason', 'timing', 'Project Delayed', '#f59e0b', 3, 0],
      ['deal_lost_reason', 'no_response', 'No Decision / Stalled', '#64748b', 4, 0],
    ];

    const optIds = {};
    for (const [cat, val, lbl, col, ord, def] of optSpecs) {
      optIds[`${cat}:${val}`] = await ensureDropdownOption(conn, {
        firmId: null,
        categoryKey: cat,
        optionValue: val,
        optionLabel: lbl,
        colorHex: col,
        sortOrder: ord,
        isDefault: def,
      });
    }

    // 7. Contextual Help Topics (Global defaults for all 14 sections)
    const helpTopics = [
      ['dashboard', 'Dashboard Overview', 'Real-time KPIs, converted pipeline revenue, and recent CRM activity.', 'Your Dashboard summarizes key business metrics converted accurately into your firm base currency. Use role-specific charts to spot stalled deals or upcoming tasks.', ['All multi-currency values convert automatically to your firm base currency.', 'Super App Admins can switch firms from the top bar.']],
      ['firms', 'Firm Management (Multi-Tenant Control)', 'Manage client firms, countries, base currencies, and seat limits.', 'Only Super App Admins can create, activate, or deactivate tenant firms. Every firm maintains strict data isolation and its own base currency.', ['Changing firm status to Inactive immediately suspends logins for that firm.', 'Use the firm context switcher to inspect firm-level CRM data.']],
      ['users', 'User & Role Management', 'Invite team members and assign Firm Admin, Manager, or Team User roles.', 'Users are strictly bound to their assigned firm. Privilege escalation beyond your own role is blocked at the API layer.', ['Firm Admins manage users inside their own firm only.', 'Deactivating a user preserves historical activity logs and ownership records.']],
      ['customers', 'Customer Accounts', 'Track B2B organizations, primary country/currency, and account health.', 'Customers represent companies you serve. Link multiple Contacts and Deals to each Customer to maintain a 360-degree view.', ['Industry and Status dropdowns come directly from Settings > Dropdown Management.', 'Use search and filters to segment accounts by country or owner.']],
      ['contacts', 'Contacts Directory', 'Manage individual stakeholders associated with your customer accounts.', 'Contacts capture decision makers and points of contact. Mark primary contacts to streamline deal and task follow-ups.', ['Every contact belongs exclusively to your firm.', 'Link contacts to existing customers for clean HubSpot-style CRM relationships.']],
      ['leads', 'Leads & Lead Conversion', 'Capture inbound or outbound prospects and convert qualified leads atomically.', 'Leads track early-stage prospects before they enter the sales pipeline. Click Convert Lead to atomically create a Customer, Contact, and optional Deal.', ['Conversion runs inside a MySQL transaction so partial records never occur.', 'Converted leads remain searchable for audit history.']],
      ['deals', 'Deals Management', 'Monitor revenue opportunities across transaction currencies and close dates.', 'Deals store both the original transaction currency and the converted base currency value using configured exchange rates.', ['Never compare raw USD and INR amounts directly—FirmFlow AI totals use base currency.', 'Demo exchange rates are clearly flagged and configurable in Settings.']],
      ['pipeline', 'Visual Sales Pipeline (Kanban)', 'Drag or move deals across customizable firm pipeline stages.', 'The Visual Sales Pipeline groups open, won, and lost deals by stage. Stage totals reflect converted firm base currency.', ['Firm Admins can customize stage names, probabilities, and order in Settings.', 'Click Move Stage on any deal card to update stage and win probability immediately.']],
      ['tasks', 'Task Management', 'Coordinate follow-up calls, demos, meetings, and proposal deadlines.', 'Create tasks linked to Customers, Contacts, Leads, or Deals. Filter by status or priority to focus your daily queue.', ['Mark tasks Completed in one click to stamp completion timestamps.', 'Priority, Status, and Type options are database-driven.']],
      ['reports', 'Reports & Multi-Currency Analytics', 'Analyze pipeline funnels, win rates, lead sources, and FX exposure.', 'Interactive Recharts visualizations aggregate deal values in your firm base currency alongside transaction currency breakdowns.', ['Filter by deal status or inspect demo vs. custom FX rates.', 'All charts read live MySQL data via REST APIs.']],
      ['activity_logs', 'Audit & Activity Logs', 'Immutable chronological trail of CRM actions across your firm.', 'Activity Logs track logins, record creations, lead conversions, pipeline movements, and admin configuration changes.', ['Logs cannot be edited or deleted by CRM users.', 'Strictly isolated per tenant firm.']],
      ['settings', 'System & Firm Settings', 'Configure Exchange Rates, Dropdowns, Pipeline Stages, Help Topics, and AI Readiness.', 'Authorized administrators customize FirmFlow AI without code deployments. Deactivating dropdown values preserves historical records.', ['Part A includes AI API key storage, model routing, and agent configuration scaffolding.', 'External LLM calls are disabled in Part A and activate in Part B.']],
      ['profile', 'My Profile & Security', 'Update your personal details, timezone, and account password.', 'Keep your contact information and password up to date. Password changes require verifying your current password via bcrypt.', ['Your role and assigned firm are displayed for reference.', 'Contact your Firm Admin for role adjustments.']],
      ['ai_hub', 'AI Readiness & Agent Governance (Part A)', 'Preview role-specific AI agents, key failover priorities, and task model routing.', 'FirmFlow AI prepares multi-key storage, provider-compliant failover order, and task-based model routing in Part A ahead of Part B live LLM integration.', ['API keys are encrypted with AES-256-GCM and masked in all responses.', 'Role-specific agents respect tenant and RBAC boundaries.']],
    ];

    for (const [sec, title, summary, md, tips] of helpTopics) {
      const [exists] = await conn.execute(
        'SELECT id FROM help_topics WHERE firm_id IS NULL AND section_key = ? LIMIT 1',
        [sec]
      );
      if (!exists.length) {
        await conn.execute(
          `INSERT INTO help_topics (firm_id, section_key, title, summary, content_markdown, tips_json, is_active)
           VALUES (NULL, ?, ?, ?, ?, ?, 1)`,
          [sec, title, summary, md, JSON.stringify(tips)]
        );
      }
    }

    // 8. Pipeline Stages per Firm
    const stagesTemplate = [
      ['Prospecting', 'prospecting', 1, 15, '#64748b', 0, 0],
      ['Qualification', 'qualification', 2, 30, '#3b82f6', 0, 0],
      ['Proposal Sent', 'proposal-sent', 3, 55, '#6366f1', 0, 0],
      ['Negotiation', 'negotiation', 4, 80, '#f59e0b', 0, 0],
      ['Closed Won', 'closed-won', 5, 100, '#10b981', 1, 0],
      ['Closed Lost', 'closed-lost', 6, 0, '#ef4444', 0, 1],
    ];

    const firmStages = {};
    for (const slug of Object.keys(firmIds)) {
      const fId = firmIds[slug];
      firmStages[slug] = {};
      for (const [name, sSlug, ord, prob, color, won, lost] of stagesTemplate) {
        const [ex] = await conn.execute(
          'SELECT id FROM pipeline_stages WHERE firm_id = ? AND slug = ? LIMIT 1',
          [fId, sSlug]
        );
        if (ex.length) {
          firmStages[slug][sSlug] = ex[0].id;
        } else {
          const [ins] = await conn.execute(
            `INSERT INTO pipeline_stages (firm_id, name, slug, sort_order, probability_pct, color_hex, is_won, is_lost, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [fId, name, sSlug, ord, prob, color, won, lost]
          );
          firmStages[slug][sSlug] = ins.insertId;
        }
      }
    }

    // Helper rate table for seed calculations
    const fxToBase = {
      'INR:INR': 1, 'USD:INR': 84, 'GBP:INR': 106.329114, 'AED:INR': 22.872703, 'EUR:INR': 91.304348,
      'USD:USD': 1, 'INR:USD': 0.011905, 'GBP:USD': 1.265823, 'AED:USD': 0.272294, 'EUR:USD': 1.086957,
      'EUR:EUR': 1, 'USD:EUR': 0.92, 'GBP:EUR': 1.164557, 'AED:EUR': 0.250511, 'INR:EUR': 0.010952,
    };

    // 9. Customers (6 per firm = 18 total), Contacts (6 per firm = 18), Leads (10 per firm = 30), Deals (8 per firm = 24), Tasks (12 per firm = 36)
    const firmProfiles = [
      {
        slug: 'apexcloud-india',
        baseCurr: 'INR',
        adminEmail: 'admin@apexcloud.in',
        mgrEmail: 'manager@apexcloud.in',
        userEmail: 'user@apexcloud.in',
        customers: [
          ['Bharat FinServe Ltd', 'fintech', 'active', 'IN', 'INR', 120000000, 'https://bharatfinserve.example.in', 'ops@bharatfinserve.example.in'],
          ['Deccan Robotics Pvt Ltd', 'manufacturing', 'active', 'IN', 'INR', 85000000, 'https://deccanrobotics.example.in', 'info@deccanrobotics.example.in'],
          ['Thames Digital Retail UK', 'retail', 'onboarding', 'GB', 'GBP', 4500000, 'https://thamesretail.example.co.uk', 'hello@thamesretail.example.co.uk'],
          ['GulfSky Logistics LLC', 'saas', 'active', 'AE', 'AED', 18000000, 'https://gulfsky.example.ae', 'it@gulfsky.example.ae'],
          ['Sierra HealthCloud Inc', 'healthcare', 'active', 'US', 'USD', 9200000, 'https://sierrahealth.example.com', 'procurement@sierrahealth.example.com'],
          ['RheinWerk Automation', 'manufacturing', 'at_risk', 'DE', 'EUR', 6800000, 'https://rheinwerk.example.de', 'contact@rheinwerk.example.de'],
        ],
        contacts: [
          ['Vikram', 'Desai', 'vikram.desai@bharatfinserve.example.in', 'CTO', 'Technology'],
          ['Meera', 'Joshi', 'meera.joshi@deccanrobotics.example.in', 'VP Procurement', 'Operations'],
          ['Oliver', 'Grant', 'oliver.grant@thamesretail.example.co.uk', 'Head of Digital', 'E-Commerce'],
          ['Tariq', 'Al-Mansoor', 'tariq@gulfsky.example.ae', 'IT Director', 'Infrastructure'],
          ['Rachel', 'Kim', 'rachel.kim@sierrahealth.example.com', 'VP Engineering', 'Platform'],
          ['Stefan', 'Keller', 's.keller@rheinwerk.example.de', 'Plant Systems Lead', 'IT'],
        ],
      },
      {
        slug: 'northstar-usa',
        baseCurr: 'USD',
        adminEmail: 'admin@northstar.us',
        mgrEmail: 'manager@northstar.us',
        userEmail: 'user@northstar.us',
        customers: [
          ['Pacific SaaS Corp', 'saas', 'active', 'US', 'USD', 24000000, 'https://pacificsaas.example.com', 'revops@pacificsaas.example.com'],
          ['Hudson Capital Group', 'fintech', 'active', 'US', 'USD', 52000000, 'https://hudsoncap.example.com', 'partners@hudsoncap.example.com'],
          ['Albion BioLabs Ltd', 'healthcare', 'onboarding', 'GB', 'GBP', 11000000, 'https://albionbio.example.co.uk', 'ops@albionbio.example.co.uk'],
          ['Indus Cloud Systems', 'saas', 'active', 'IN', 'INR', 410000000, 'https://induscloud.example.in', 'contact@induscloud.example.in'],
          ['Oasis Retail Holdings', 'retail', 'active', 'AE', 'AED', 32000000, 'https://oasisretail.example.ae', 'tech@oasisretail.example.ae'],
          ['Bavaria Mobility GmbH', 'manufacturing', 'at_risk', 'DE', 'EUR', 19500000, 'https://bavariamobility.example.de', 'digital@bavariamobility.example.de'],
        ],
        contacts: [
          ['Jordan', 'Blake', 'j.blake@pacificsaas.example.com', 'CRO', 'Revenue'],
          ['Sophia', 'Chen', 's.chen@hudsoncap.example.com', 'Managing Director', 'Investments'],
          ['Charlotte', 'Davies', 'c.davies@albionbio.example.co.uk', 'COO', 'Operations'],
          ['Karthik', 'Subramanian', 'karthik@induscloud.example.in', 'Director of Cloud', 'Engineering'],
          ['Layla', 'Hassan', 'layla@oasisretail.example.ae', 'Head of Omnichannel', 'Digital'],
          ['Tobias', 'Hoffmann', 't.hoffmann@bavariamobility.example.de', 'CIO', 'IT'],
        ],
      },
      {
        slug: 'eurobridge-de',
        baseCurr: 'EUR',
        adminEmail: 'admin@eurobridge.de',
        mgrEmail: 'manager@eurobridge.de',
        userEmail: 'user@eurobridge.de',
        customers: [
          ['NordicPay Solutions GmbH', 'fintech', 'active', 'DE', 'EUR', 14200000, 'https://nordicpay.example.de', 'hello@nordicpay.example.de'],
          ['AlpenMed Diagnostics', 'healthcare', 'active', 'DE', 'EUR', 9800000, 'https://alpenmed.example.de', 'it@alpenmed.example.de'],
          ['Mayfair Wealth Partners', 'fintech', 'active', 'GB', 'GBP', 16500000, 'https://mayfairwealth.example.co.uk', 'ops@mayfairwealth.example.co.uk'],
          ['Emirates Trade Hub', 'retail', 'onboarding', 'AE', 'AED', 28000000, 'https://emiratestrade.example.ae', 'trade@emiratestrade.example.ae'],
          ['Atlantic Commerce Inc', 'saas', 'active', 'US', 'USD', 15000000, 'https://atlanticcommerce.example.com', 'info@atlanticcommerce.example.com'],
          ['Vayu Grid Energy', 'manufacturing', 'active', 'IN', 'INR', 360000000, 'https://vayugrid.example.in', 'systems@vayugrid.example.in'],
        ],
        contacts: [
          ['Maximilian', 'Bauer', 'm.bauer@nordicpay.example.de', 'VP Product', 'Payments'],
          ['Katharina', 'Wolf', 'k.wolf@alpenmed.example.de', 'Head of IT', 'Technology'],
          ['Arthur', 'Pendleton', 'a.pendleton@mayfairwealth.example.co.uk', 'Partner', 'Advisory'],
          ['Zayd', 'Al-Nahyan', 'zayd@emiratestrade.example.ae', 'Commercial Lead', 'Partnerships'],
          ['Nathan', 'Brooks', 'n.brooks@atlanticcommerce.example.com', 'SVP Sales', 'Growth'],
          ['Divya', 'Menon', 'divya.menon@vayugrid.example.in', 'Head of Digital Grid', 'Engineering'],
        ],
      },
    ];

    const sampleLeadNames = [
      ['Arjun', 'Kapoor', 'MetroPay India', 'IN', 'INR', 450000],
      ['Neha', 'Sharma', 'Kaveri Logistics', 'IN', 'INR', 780000],
      ['Liam', 'OConnor', 'Celtic Cloud', 'GB', 'GBP', 18500],
      ['Emily', 'Watson', 'BrightPath Bio', 'US', 'USD', 32000],
      ['Omar', 'Farooq', 'Dune AI Labs', 'AE', 'AED', 95000],
      ['Felix', 'Schulz', 'Elbe Robotics', 'DE', 'EUR', 28000],
      ['Sanya', 'Malhotra', 'Zest Retail Tech', 'IN', 'INR', 620000],
      ['Noah', 'Parker', 'Summit Analytics', 'US', 'USD', 44000],
      ['Amina', 'Saeed', 'Crescent FinTech', 'AE', 'AED', 120000],
      ['Clara', 'Mueller', 'Bavaria Grid', 'DE', 'EUR', 39000],
    ];

    const leadSources = ['website', 'referral', 'linkedin', 'event', 'cold_call'];
    const leadStatuses = ['new', 'contacted', 'qualified', 'nurturing', 'new'];
    const leadPriorities = ['high', 'medium', 'low'];
    const dealStagesOrder = ['prospecting', 'qualification', 'proposal-sent', 'negotiation', 'closed-won', 'proposal-sent', 'qualification', 'closed-lost'];
    const dealCurrencies = ['INR', 'USD', 'GBP', 'AED', 'EUR', 'USD', 'EUR', 'GBP'];
    const dealAmounts = [850000, 24000, 18000, 75000, 34000, 48000, 29500, 14000];
    const taskPriorities = ['urgent', 'high', 'medium', 'low'];
    const taskStatuses = ['pending', 'in_progress', 'completed', 'pending'];
    const taskTypes = ['call', 'email', 'meeting', 'demo'];

    for (let fIdx = 0; fIdx < firmProfiles.length; fIdx++) {
      const fp = firmProfiles[fIdx];
      const fId = firmIds[fp.slug];
      const adminId = userMap[fp.adminEmail];
      const mgrId = userMap[fp.mgrEmail];
      const usrId = userMap[fp.userEmail];
      const owners = [adminId, mgrId, usrId];

      // Check if firm already has customers seeded (to stay strictly idempotent & never duplicate)
      const [custCheck] = await conn.execute('SELECT COUNT(*) AS cnt FROM customers WHERE firm_id = ?', [fId]);
      let custIds = [];
      let contactIds = [];

      if (custCheck[0].cnt === 0) {
        for (let i = 0; i < fp.customers.length; i++) {
          const [cName, indKey, stKey, cCode, currCode, rev, web, email] = fp.customers[i];
          const [cRes] = await conn.execute(
            `INSERT INTO customers (firm_id, name, industry_option_id, status_option_id, country_code, currency_code, annual_revenue, website, email, owner_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              fId,
              cName,
              optIds[`customer_industry:${indKey}`],
              optIds[`customer_status:${stKey}`],
              cCode,
              currCode,
              rev,
              web,
              email,
              owners[i % owners.length],
              adminId,
            ]
          );
          custIds.push(cRes.insertId);

          const [fName, lName, ctEmail, jobTitle, dept] = fp.contacts[i];
          const [ctRes] = await conn.execute(
            `INSERT INTO contacts (firm_id, customer_id, first_name, last_name, email, job_title, department, status_option_id, is_primary, owner_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            [
              fId,
              cRes.insertId,
              fName,
              lName,
              ctEmail,
              jobTitle,
              dept,
              optIds['contact_status:decision_maker'],
              owners[i % owners.length],
              adminId,
            ]
          );
          contactIds.push(ctRes.insertId);
        }
      } else {
        const [existingCusts] = await conn.execute('SELECT id FROM customers WHERE firm_id = ? ORDER BY id ASC', [fId]);
        custIds = existingCusts.map((r) => r.id);
        const [existingCts] = await conn.execute('SELECT id FROM contacts WHERE firm_id = ? ORDER BY id ASC', [fId]);
        contactIds = existingCts.map((r) => r.id);
      }

      // Leads (10 per firm = 30 total)
      const [leadCheck] = await conn.execute('SELECT COUNT(*) AS cnt FROM leads WHERE firm_id = ?', [fId]);
      if (leadCheck[0].cnt === 0) {
        for (let i = 0; i < sampleLeadNames.length; i++) {
          const [fn, ln, comp, ctry, curr, estVal] = sampleLeadNames[i];
          const rate = fxToBase[`${curr}:${fp.baseCurr}`] || 1;
          const baseVal = Number((estVal * rate).toFixed(2));
          await conn.execute(
            `INSERT INTO leads (firm_id, first_name, last_name, company_name, email, phone, country_code, currency_code, estimated_value, base_estimated_value, source_option_id, status_option_id, priority_option_id, owner_id, notes, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              fId,
              fn,
              ln,
              `${comp} (${fp.slug.split('-')[0].toUpperCase()})`,
              `${fn.toLowerCase()}.${ln.toLowerCase()}@${fp.slug}.demo`,
              '+1-555-010' + i,
              ctry,
              curr,
              estVal,
              baseVal,
              optIds[`lead_source:${leadSources[i % leadSources.length]}`],
              optIds[`lead_status:${leadStatuses[i % leadStatuses.length]}`],
              optIds[`lead_priority:${leadPriorities[i % leadPriorities.length]}`],
              owners[i % owners.length],
              'Seeded demonstration prospect for multi-currency CRM evaluation.',
              mgrId,
            ]
          );
        }
      }

      // Deals (8 per firm = 24 total)
      const [dealCheck] = await conn.execute('SELECT COUNT(*) AS cnt FROM deals WHERE firm_id = ?', [fId]);
      let dealIds = [];
      if (dealCheck[0].cnt === 0 && custIds.length > 0) {
        const dealTitles = [
          'Enterprise Cloud Migration',
          'Annual Advisory Retainer',
          'Multi-Region ERP Rollout',
          'Payment Gateway Integration',
          'Data Lake Modernization',
          'RevOps Automation Suite',
          'Compliance & Security Audit',
          'Global Expansion Phase 1',
        ];
        for (let i = 0; i < dealTitles.length; i++) {
          const stageSlug = dealStagesOrder[i];
          const stageId = firmStages[fp.slug][stageSlug];
          const curr = dealCurrencies[i];
          const amt = dealAmounts[i];
          const rate = fxToBase[`${curr}:${fp.baseCurr}`] || 1;
          const baseAmt = Number((amt * rate).toFixed(2));
          const status = stageSlug === 'closed-won' ? 'won' : stageSlug === 'closed-lost' ? 'lost' : 'open';
          const prob = stageSlug === 'closed-won' ? 100 : stageSlug === 'closed-lost' ? 0 : 25 + (i % 4) * 15;
          const lostReason = status === 'lost' ? optIds['deal_lost_reason:competitor'] : null;

          const [dRes] = await conn.execute(
            `INSERT INTO deals (firm_id, title, customer_id, contact_id, stage_id, amount, currency_code, exchange_rate_used, base_amount, probability_pct, expected_close_date, status, lost_reason_option_id, owner_id, notes, closed_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD('2026-12-15', INTERVAL ? DAY), ?, ?, ?, ?, ?, ?)`,
            [
              fId,
              `${dealTitles[i]} - Q4`,
              custIds[i % custIds.length],
              contactIds[i % contactIds.length] || null,
              stageId,
              amt,
              curr,
              rate,
              baseAmt,
              prob,
              (i + 1) * 7,
              status,
              lostReason,
              owners[i % owners.length],
              'Demo deal seeded with converted base currency valuation.',
              status !== 'open' ? new Date() : null,
              mgrId,
            ]
          );
          dealIds.push(dRes.insertId);
        }
      } else {
        const [existingDeals] = await conn.execute('SELECT id FROM deals WHERE firm_id = ? ORDER BY id ASC', [fId]);
        dealIds = existingDeals.map((r) => r.id);
      }

      // Tasks (12 per firm = 36 total)
      const [taskCheck] = await conn.execute('SELECT COUNT(*) AS cnt FROM tasks WHERE firm_id = ?', [fId]);
      if (taskCheck[0].cnt === 0) {
        const taskTitles = [
          'Executive discovery call',
          'Send multi-currency pricing proposal',
          'Review MSA & compliance checklist',
          'Technical architecture walkthrough',
          'Confirm renewal budget with CFO',
          'Schedule stakeholder product demo',
          'Follow up on security questionnaire',
          'Prepare quarterly business review deck',
          'Verify onboarding kickoff dates',
          'Update deal forecast probability',
          'Share implementation timeline PDF',
          'Post-demo stakeholder check-in',
        ];
        for (let i = 0; i < taskTitles.length; i++) {
          const stKey = taskStatuses[i % taskStatuses.length];
          await conn.execute(
            `INSERT INTO tasks (firm_id, title, description, entity_type, entity_id, priority_option_id, status_option_id, type_option_id, due_date, completed_at, assigned_to, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), ?, ?, ?)`,
            [
              fId,
              taskTitles[i],
              'Seeded CRM follow-up task.',
              dealIds.length ? 'deal' : 'customer',
              dealIds.length ? dealIds[i % dealIds.length] : custIds[i % custIds.length],
              optIds[`task_priority:${taskPriorities[i % taskPriorities.length]}`],
              optIds[`task_status:${stKey}`],
              optIds[`task_type:${taskTypes[i % taskTypes.length]}`],
              i - 2,
              stKey === 'completed' ? new Date() : null,
              owners[i % owners.length],
              mgrId,
            ]
          );
        }
      }

      // Activity Logs (initial seed entry if none for firm)
      const [logCheck] = await conn.execute('SELECT COUNT(*) AS cnt FROM activity_logs WHERE firm_id = ?', [fId]);
      if (logCheck[0].cnt === 0) {
        await conn.execute(
          `INSERT INTO activity_logs (firm_id, user_id, user_role, action, entity_type, entity_id, description)
           VALUES (?, ?, 'firm_admin', 'SEED_INIT', 'firm', ?, ?)`,
          [fId, adminId, String(fId), `Initialized sample CRM workspace for firm slug ${fp.slug}`]
        );
      }
    }

    // 10. Part A AI Scaffolding: Task-Based Model Routes & Role-Specific AI Agents
    const routeSpecs = [
      ['lead_scoring', 'team_user', 'google_gemini', 'gemini-2.5-flash', 'openai', 'gpt-4o-mini'],
      ['deal_forecasting', 'manager', 'anthropic', 'claude-3-7-sonnet', 'google_gemini', 'gemini-2.5-pro'],
      ['executive_briefing', 'firm_admin', 'openai', 'gpt-4o', 'anthropic', 'claude-3-7-sonnet'],
      ['tenant_governance_audit', 'super_app_admin', 'google_gemini', 'gemini-2.5-pro', 'openai', 'gpt-4o'],
    ];
    for (const [taskType, role, pProv, pMod, fProv, fMod] of routeSpecs) {
      const [ex] = await conn.execute(
        'SELECT id FROM ai_model_routes WHERE firm_id IS NULL AND task_type = ? AND target_role = ? LIMIT 1',
        [taskType, role]
      );
      if (!ex.length) {
        await conn.execute(
          `INSERT INTO ai_model_routes (firm_id, task_type, target_role, primary_provider, primary_model, fallback_provider, fallback_model, is_enabled)
           VALUES (NULL, ?, ?, ?, ?, ?, ?, 0)`,
          [taskType, role, pProv, pMod, fProv, fMod]
        );
      }
    }

    const agentSpecs = [
      [
        'platform_governance_copilot',
        'Platform Governance Copilot',
        'super_app_admin',
        'Assists Super App Admins with multi-tenant health summaries, currency rate audits, and firm onboarding diagnostics (Part B active).',
        'You are FirmFlow Platform Governance Copilot. Only summarize platform-level firm telemetry and respect strict tenant boundaries.',
        ['firms', 'users', 'reports', 'settings', 'activity_logs'],
      ],
      [
        'firm_operations_strategist',
        'Firm Operations Strategist',
        'firm_admin',
        'Helps Firm Admins optimize pipeline conversion, dropdown hygiene, FX exposure, and team capacity within their firm.',
        'You are Firm Operations Strategist. Analyze firm-scoped revenue in base currency and recommend workflow optimizations.',
        ['dashboard', 'users', 'customers', 'deals', 'pipeline', 'reports', 'settings'],
      ],
      [
        'sales_pipeline_manager_ai',
        'Sales Pipeline Manager AI',
        'manager',
        'Coaches Managers on stalled deals, forecast accuracy, lead qualification bottlenecks, and rep task load.',
        'You are Sales Pipeline Manager AI. Focus on deal velocity, win rates, and team follow-up execution.',
        ['dashboard', 'leads', 'deals', 'pipeline', 'tasks', 'reports'],
      ],
      [
        'deal_task_productivity_assistant',
        'Deal & Task Productivity Assistant',
        'team_user',
        'Drafts outreach follow-ups, prioritizes daily tasks, and summarizes assigned lead/deal context for Team Users.',
        'You are Deal & Task Productivity Assistant. Only reference leads, deals, and tasks accessible to the current user.',
        ['leads', 'contacts', 'deals', 'pipeline', 'tasks'],
      ],
    ];
    for (const [key, name, role, desc, prompt, modules] of agentSpecs) {
      const [ex] = await conn.execute(
        'SELECT id FROM ai_agents WHERE firm_id IS NULL AND agent_key = ? LIMIT 1',
        [key]
      );
      if (!ex.length) {
        await conn.execute(
          `INSERT INTO ai_agents (firm_id, agent_key, name, target_role, description, system_prompt_template, allowed_modules_json, is_active)
           VALUES (NULL, ?, ?, ?, ?, ?, ?, 1)`,
          [key, name, role, desc, prompt, JSON.stringify(modules)]
        );
      }
    }

    await conn.commit();
    console.log('[DB Seed] Sample multi-tenant CRM data seeded successfully (idempotent).');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

if (require.main === module) {
  seedDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB Seed Error]:', err.message);
      process.exit(1);
    });
}

module.exports = { seedDb };
