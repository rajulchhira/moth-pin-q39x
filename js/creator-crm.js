/* Creator CRM dashboard — desk295 shared (CDN re-bust); desk294 shared AdminCore progress; desk293 hides Overview>Students email/mobile */
(function () {
  const PROD_KEY = "tradeshalaCreatorProduction";
  const SOCIAL_KEY = "tradeshalaCreatorSocialLinks";
  const SOCIAL_CACHE_KEY = "tradeshalaCreatorSocialCache";
  const SOCIAL_API_KEY = "tradeshalaCreatorSocialApiV1";
  const THEME_KEY = "crmTheme";
  const ACCORDION_KEY = "crmAccordionOpen";
  const STUDENTS_DEMO_KEY = "crmStudentsDemoV1";
  // V2 drops poisoned V1 seeds (queue demos were written without demo:true).
  const STUDIO_SCRIPTS_KEY = "crmStudioScriptsV2";
  const STUDIO_RECORDINGS_KEY = "crmStudioRecordingsV2";
  const STUDIO_QUEUE_KEY = "crmStudioEditingQueueV2";
  const STUDIO_LIBRARY_KEY = "crmStudioContentLibraryV2";
  const STUDY_KEY = "crmStudyMaterialsV2";
  const STUDIO_LEGACY_KEYS = [
    "crmStudioScriptsV1",
    "crmStudioRecordingsV1",
    "crmStudioEditingQueueV1",
    "crmStudioContentLibraryV1",
    "crmStudyMaterialsV1"
  ];
  const TICKETS_KEY = "crmCreatorTicketsV1";
  const PROFILE_KEY = "crmCreatorProfileV1";
  const ACTIVE_DAYS = 14;
  const DEFAULT_PERIOD = 30;
  const EDIT_STATUSES = ["Under Review", "Editing", "Post Review", "Client Review", "Completed"];
  const VIDEO_ACCEPT = "video/*,.mp4,.webm,.mov,.m4v,.avi,.mkv";
  const STUDY_ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp,.gif,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  /** Owner/Control script posts — PDF or Word only. */
  const SCRIPT_ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const SCRIPT_HINT = "Accepts PDF, DOC and DOCX files (up to 25MB)";
  const SCRIPT_MAX_BYTES = 25 * 1024 * 1024;
  /** When MEDIA R2 is unbound, scripts fall back to SALES KV (safe under 25 MiB KV limit). */
  const SCRIPT_KV_FALLBACK_MAX_BYTES = 20 * 1024 * 1024;
  const RECORDINGS_MEDIA_MISSING_MSG =
    "Video uploads need MEDIA R2 storage. Ask the owner to bind the bizgarh-media bucket as MEDIA in Cloudflare Pages (Settings → Bindings), then redeploy.";
  /** @type {Map<string, { blob: Blob, url: string }>} */
  const studioBlobs = new Map();
  /** Staged owner-desk script files (Post/Cancel) — not uploaded until Post. */
  /** @type {File[]} */
  let pendingScriptFiles = [];

  /**
   * Owner desk mount (Control → CRM → open creator).
   * When set, session()/views use this creator's scope while AdminCore.can stays owner-powered.
   * @type {null | { staff: object, view: string, host: HTMLElement, onBack: Function|null }}
   */
  let ownerMode = null;
  let handlersBound = false;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function ensureCreatorSeed() {
    if (typeof seedLms === "function") seedLms();
    if (typeof AdminCore !== "undefined" && AdminCore.migrateStaff) AdminCore.migrateStaff();
    if (typeof AdminCore !== "undefined" && AdminCore.seedControlPlane) AdminCore.seedControlPlane();
    // Rehan Khan CRM: same staff email as /control KV (password checked on the server)
    if (typeof AdminCore !== "undefined" && AdminCore.ensureRehanCreator) {
      try { AdminCore.ensureRehanCreator(); } catch { /* ignore */ }
    }
    // Never re-seed MENTORS[] as Sub-admins / creators — purge leftovers.
    if (typeof AdminCore !== "undefined" && AdminCore.purgeDemoMentorStaff) {
      try { AdminCore.purgeDemoMentorStaff({ push: false }); } catch { /* ignore */ }
    }

    const staff = typeof staffList === "function" ? staffList() : [];

    if (typeof courseOwners === "function" && typeof setCourseOwners === "function" && typeof allCourses === "function") {
      const owners = courseOwners();
      allCourses().forEach((c) => {
        if (!owners[c.id]) {
          const match = staff.find((s) => (s.role === "creator" || s.creatorEnabled) && s.name === c.instructor);
          if (match) owners[c.id] = match.email;
        }
      });
      setCourseOwners(owners);
    }

    // Never seed fake analytics/enrolls — CRM shows real control/KV data only.
    try { purgeCrmDemoFill(); } catch { /* ignore */ }
  }

  const CRM_DEMO_EMAILS = new Set([
    "riya@gmail.com", "omkar@gmail.com", "pooja@gmail.com", "sahil@gmail.com",
    "dev@gmail.com", "mehul@gmail.com", "ananya.b@gmail.com", "kabir.s@gmail.com",
    "nisha.b@gmail.com", "vikram.g@gmail.com", "ankit.rao@gmail.com", "sneha.p@gmail.com",
    "karan.m@gmail.com", "divya.i@gmail.com", "ritesh@gmail.com", "kavya@gmail.com"
  ]);
  /** Keep in sync with HIDDEN_COUNT_EMAILS in functions/_shared/commerce.js / js/admin-core.js / js/app.js. */
  const CRM_HIDDEN_COUNT_EMAILS = new Set([
    "saurabh.rajak.9@gmail.com",
    "rajulchhira1@gmail.com",
    "bizgarh@gmail.com",
    "anandbasu.official@gmail.com"
  ]);
  const CRM_TEST_ACCESS_EMAILS = new Set([
    "saurabh.rajak.9@gmail.com"
  ]);

  function isCrmDemoOrder(o) {
    if (!o) return false;
    const mail = String(o.email || o.studentEmail || "").trim().toLowerCase();
    if (CRM_DEMO_EMAILS.has(mail) || CRM_HIDDEN_COUNT_EMAILS.has(mail)) return true;
    const id = String(o.id || o.orderId || "");
    const tx = String(o.tx || "");
    return /^ord-demo/i.test(id) || /^TXNDEMO/i.test(tx) || /^out-/i.test(id);
  }

  function purgeCrmDemoFill() {
    try {
      if (localStorage.getItem("crmDemoFillPurgedV2") === "1") return;
    } catch { /* ignore */ }
    const isDemo = (email) => CRM_DEMO_EMAILS.has(String(email || "").toLowerCase());
    if (typeof readList === "function" && typeof writeList === "function") {
      try {
        if (typeof USERS_KEY !== "undefined") {
          writeList(USERS_KEY, readList(USERS_KEY).filter((u) => !isDemo(u.email)));
        }
      } catch { /* ignore */ }
      try {
        if (typeof ALL_ENROLL_KEY !== "undefined") {
          writeList(ALL_ENROLL_KEY, readList(ALL_ENROLL_KEY).filter((e) => !isDemo(e.email)));
        }
      } catch { /* ignore */ }
    }
    if (typeof AdminCore !== "undefined" && AdminCore.orders && typeof saveStore === "function") {
      try {
        const orders = AdminCore.orders().filter((o) => !isDemo(o.email) && !String(o.id || "").startsWith("out-"));
        const key = (typeof ORDER_KEY !== "undefined" && ORDER_KEY) || "tradeshalaOrders";
        saveStore(key, orders);
      } catch { /* ignore */ }
    }
    if (typeof AdminCore !== "undefined" && AdminCore.tickets && typeof saveStore === "function") {
      try {
        const tickets = AdminCore.tickets().filter((t) => !isDemo(t.email) && !String(t.id || "").startsWith("crm-st-"));
        const key = (typeof TICKET_KEY !== "undefined" && TICKET_KEY) || "tradeshalaTickets";
        saveStore(key, tickets);
      } catch { /* ignore */ }
    }
    try {
      localStorage.removeItem(STUDENTS_DEMO_KEY);
      localStorage.removeItem("crmAnalyticsOutstandingV1");
      localStorage.removeItem("tradeshalaAnalyticsV2");
      STUDIO_LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
      // Allow one more purge pass if demo LMS seeds reappear after staff hydrate.
      localStorage.setItem("crmDemoFillPurgedV2", "1");
      localStorage.setItem("crmStudioDemoPurgedV2", "1");
    } catch { /* ignore */ }
  }

  function session() {
    if (ownerMode && ownerMode.staff) return ownerMode.staff;
    if (typeof AdminCore !== "undefined" && AdminCore.session) return AdminCore.session();
    try { return JSON.parse(localStorage.getItem(STAFF_SESSION_KEY) || "null"); } catch { return null; }
  }

  function isOwnerDesk() {
    return !!ownerMode;
  }

  /** Owner keeps full edit power even while CRM data is scoped to the selected creator. */
  function ownerHasFullEdit() {
    return isOwnerDesk()
      && typeof AdminCore !== "undefined"
      && typeof AdminCore.canAccessOwnerCrm === "function"
      && AdminCore.canAccessOwnerCrm();
  }

  function isCreatorStaff(s) {
    if (!s) return false;
    if (typeof AdminCore !== "undefined" && AdminCore.normalizeStaff) s = AdminCore.normalizeStaff(s);
    if (s.creatorEnabled) return true;
    if (s.role === "creator") return true;
    if (s.role === "owner" || s.role === "superadmin") return true;
    return false;
  }

  /** Control Sub-admin staff row linked to this CRM session (generic, not Rehan-only). */
  function linkedControlStaff(s) {
    if (!s) return null;
    const mail = String(s.email || "").trim().toLowerCase();
    let row = null;
    if (typeof AdminCore !== "undefined" && AdminCore.staffRow) {
      try { row = AdminCore.staffRow(mail) || AdminCore.staffRow(s.email); } catch { row = null; }
    }
    if (!row && typeof staffList === "function") {
      try {
        row = (staffList() || []).find((x) => String(x?.email || "").trim().toLowerCase() === mail) || null;
      } catch { row = null; }
    }
    const base = row || s;
    if (typeof AdminCore !== "undefined" && AdminCore.normalizeStaff) {
      try { return AdminCore.normalizeStaff(base); } catch { /* fall through */ }
    }
    return base;
  }

  function pickStaffPhoto(raw) {
    const v = String(raw || "").trim();
    if (!v) return "";
    // Keep under-budget inline DPs from Control (KV drops >200KB).
    if (v.startsWith("data:") && v.length > 200 * 1024) return "";
    if (/randomuser\.me/i.test(v)) return "";
    return v;
  }

  // desk335: /img/* is cached for a year; a new version string makes browsers fetch DPs fresh.
  function creatorAvatar(s) {
    const v = String(creatorAvatarRaw(s) || "");
    if (!/^\/img\/[^?#]+\.(jpe?g|png|webp|svg)/i.test(v)) return v;
    return v.split("?")[0] + "?v=desk335";
  }

  function creatorAvatarRaw(s) {
    const linked = linkedControlStaff(s) || s;
    const fromStaff = pickStaffPhoto(linked?.photo);
    if (fromStaff) return fromStaff;
    if (typeof photoFor === "function" && linked?.name) {
      const p = pickStaffPhoto(photoFor(linked.name));
      if (p) return p;
    }
    const face = linked?.faceKey || (typeof instructorSlug === "function" ? instructorSlug(linked?.name || "") : "");
    if (face === "rehan-khan" || linked?.name === "Rehan Khan") {
      return "/img/instructors/rehan-khan.jpg?v=desk218";
    }
    if (face) return `/img/instructors/${face}.jpg`;
    const mentors = typeof MENTORS !== "undefined" ? MENTORS : [];
    const hit = mentors.find((m) => m.name === linked?.name);
    return (hit && hit.img) || "/img/bizgarh-avatar.png";
  }

  function creatorHeaderLabel(s) {
    const linked = linkedControlStaff(s) || s;
    const name = linked?.name || s?.name || "Creator";
    const loginId = (typeof AdminCore !== "undefined" && AdminCore.isRehanStaffEmail && AdminCore.isRehanStaffEmail(s?.email))
      ? "rehan@bizgarh.in"
      : ((typeof AdminCore !== "undefined" && AdminCore.staffLoginId) ? AdminCore.staffLoginId(s?.email || linked?.email || "") : (s?.email || linked?.email || ""));
    return { linked, name, loginId };
  }

  function ownedCourseIds(staff) {
    if (typeof AdminCore !== "undefined" && AdminCore.ownedCourseIds) return AdminCore.ownedCourseIds(staff);
    const s = staff || session();
    if (!s || typeof allCourses !== "function") return [];
    return allCourses()
      .filter((c) => (typeof ownerEmailOf === "function" ? ownerEmailOf(c) === s.email : false) || c.instructor === s.name)
      .map((c) => c.id);
  }

  function isDemoEmailCrm(email) {
    const e = String(email || "").trim().toLowerCase();
    if (!e) return false;
    if (CRM_DEMO_EMAILS.has(e) || CRM_HIDDEN_COUNT_EMAILS.has(e)) return true;
    if (typeof isHiddenCountEmail === "function" && isHiddenCountEmail(e)) return true;
    if (typeof isTestAccessEmail === "function" && isTestAccessEmail(e)) return true;
    return typeof AdminCore !== "undefined" && typeof AdminCore.isDemoLearnerEmail === "function"
      ? AdminCore.isDemoLearnerEmail(e)
      : false;
  }

  function creatorEnrolls(staff) {
    const mine = new Set(ownedCourseIds(staff));
    const all = typeof readList === "function" ? readList(ALL_ENROLL_KEY) : [];
    return all.filter((e) => e && mine.has(e.courseId) && !isDemoEmailCrm(e.email));
  }

  function creatorSalesSummary(staff, range) {
    const courseIds = ownedCourseIds(staff);
    if (typeof AdminCore !== "undefined" && typeof AdminCore.salesSummary === "function") {
      return AdminCore.salesSummary({
        creatorEmail: staff?.email || "",
        courseIds,
        range: range || "all"
      });
    }
    return {
      ordersAll: [], paidOrdersAll: [], paidOrders: [], todayOrders: [], monthOrders: [],
      outstandingOrders: [], salesCount: 0, salesCountAll: 0, uniqueBuyers: 0, uniqueBuyersAll: 0,
      revenue: 0, revenueAll: 0, todayRevenue: 0, monthRevenue: 0, pendingPayments: 0,
      commissionsAll: [], commissions: [], activeCommsAll: [], commissionCount: 0,
      commissionTotal: 0, pendingCommission: 0
    };
  }

  function uniqueStudents(enrolls) {
    const map = new Map();
    enrolls.forEach((e) => {
      const key = String(e.email || "").toLowerCase();
      if (!key) return;
      if (!map.has(key)) map.set(key, e);
    });
    return Array.from(map.values());
  }

  function inLastDays(iso, days) {
    const t = new Date(iso || 0).getTime();
    if (!Number.isFinite(t) || !t) return false;
    return t >= Date.now() - days * 86400000;
  }

  function hasLearningActivity(email, courseIds) {
    if (typeof progressStore !== "function") return false;
    const all = progressStore();
    const byUser = all[email] || all[String(email).toLowerCase()] || null;
    if (!byUser) return false;
    return courseIds.some((cid) => {
      const p = byUser[cid];
      if (!p || !p.lessons) return false;
      return Object.keys(p.lessons).some((k) => p.lessons[k]);
    });
  }

  /* ---------- desk388: the creator's share of a sale ----------
   * A course is charged base price + 18% GST + 2% platform fee (desk379). Since then every order
   * keeps `net` = base price after any discount (GST and fee excluded) and stores `gst`,
   * `platformFee` and `paid` (what the learner paid) beside it. Older orders have no GST: their
   * net is the course revenue as it is. Bizgarh and the creator split that 50:50. */
  const CREATOR_REVENUE_SHARE = 0.5;
  const money2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  /** Course revenue of an order: what the learner paid minus GST, platform fee and discount. */
  function orderCourseRevenue(o) {
    if (!o) return 0;
    let net = Math.max(0, Number(o.net != null ? o.net : o.amount || 0) || 0);
    const charges = Math.max(0, Number(o.gst) || 0) + Math.max(0, Number(o.platformFee) || 0);
    const paid = Math.max(0, Number(o.paid) || 0);
    // Never deduct twice: only when this net still holds the GST + fee (net above paid − charges).
    if (charges > 0 && paid > 0 && net > paid - charges + 0.01) net = Math.max(0, net - charges);
    return money2(net);
  }

  /** The creator's 50% of an order's course revenue. */
  function creatorShareOf(o) {
    return money2(orderCourseRevenue(o) * CREATOR_REVENUE_SHARE);
  }

  function sumCreatorShare(orders) {
    return money2((orders || []).reduce((s, o) => s + creatorShareOf(o), 0));
  }

  /**
   * Metric rules (creator-scoped):
   * - Total Students: unique emails enrolled in any of this creator's courses
   * - New Students: unique emails whose first enroll into this creator's courses
   *   falls inside the selected period (default 30 days)
   * - Active Students: subset of Total with either (a) any lesson progress on a
   *   creator course, or (b) an enroll into a creator course in the last ACTIVE_DAYS (14)
   * - Total Revenue: the creator's 50% share of the course revenue (paid − GST − platform fee)
   *   of PAID orders attributed to this creator in the period (desk388)
   */
  function computeMetrics(staff, periodDays) {
    const days = Number(periodDays) || DEFAULT_PERIOD;
    const enrolls = creatorEnrolls(staff);
    const courseIds = ownedCourseIds(staff);
    const students = uniqueStudents(enrolls);

    const firstEnrollAt = new Map();
    enrolls.forEach((e) => {
      const key = String(e.email || "").toLowerCase();
      const t = new Date(e.at || 0).getTime();
      if (!key || !t) return;
      if (!firstEnrollAt.has(key) || t < firstEnrollAt.get(key)) firstEnrollAt.set(key, t);
    });

    const newStudents = students.filter((s) => {
      const t = firstEnrollAt.get(String(s.email || "").toLowerCase());
      return t && t >= Date.now() - days * 86400000;
    });

    const prevNew = students.filter((s) => {
      const t = firstEnrollAt.get(String(s.email || "").toLowerCase());
      return t && t < Date.now() - days * 86400000 && t >= Date.now() - days * 2 * 86400000;
    });

    const active = students.filter((s) => {
      const mail = String(s.email || "").toLowerCase();
      if (hasLearningActivity(mail, courseIds) || hasLearningActivity(s.email, courseIds)) return true;
      return enrolls.some((e) => String(e.email || "").toLowerCase() === mail && inLastDays(e.at, ACTIVE_DAYS));
    });

    const prevActiveCutStart = Date.now() - (ACTIVE_DAYS + days) * 86400000;
    const prevActiveCutEnd = Date.now() - days * 86400000;
    const prevActive = students.filter((s) => {
      const mail = String(s.email || "").toLowerCase();
      return enrolls.some((e) => {
        const t = new Date(e.at || 0).getTime();
        return String(e.email || "").toLowerCase() === mail && t >= prevActiveCutStart && t < prevActiveCutEnd;
      });
    });

    const totalNow = students.length;
    const totalPrev = students.filter((s) => {
      const t = firstEnrollAt.get(String(s.email || "").toLowerCase());
      return t && t < Date.now() - days * 86400000;
    }).length;

    const rangeKey = days + "d";
    const summary = creatorSalesSummary(staff, rangeKey);
    // desk388: only the creator's share. paidOrders = PAID orders in the period (refunded,
    // cancelled, failed and pending orders are not PAID, so they never count).
    const revenue = sumCreatorShare(summary.paidOrders);
    const bounds = (typeof AdminCore !== "undefined" && typeof AdminCore.rangeBounds === "function")
      ? AdminCore.rangeBounds(rangeKey)
      : { from: Date.now() - days * 86400000, to: Date.now() };
    const prevStart = bounds.from - days * 86400000;
    const prevRevenue = summary.paidOrdersAll.reduce((acc, o) => {
      const t = new Date(o.at || 0).getTime();
      if (Number.isFinite(t) && t >= prevStart && t < bounds.from) {
        return acc + creatorShareOf(o);
      }
      return acc;
    }, 0);

    const pct = (cur, prev) => {
      if (!prev) return cur ? 100 : 0;
      return Math.round(((cur - prev) / prev) * 1000) / 10;
    };

    const spark = (base, wobble) => Array.from({ length: 8 }, (_, i) => {
      const wave = Math.sin(i * 0.9 + wobble) * 0.12 + 1;
      return Math.max(0, Math.round(base * (0.55 + i * 0.06) * wave));
    });

    return {
      totalStudents: totalNow,
      totalDelta: pct(totalNow, totalPrev),
      newStudents: newStudents.length,
      newDelta: pct(newStudents.length, prevNew.length),
      activeStudents: active.length,
      activeDelta: pct(active.length, prevActive.length),
      salesCount: summary.salesCount,
      salesCountAll: summary.salesCountAll,
      revenue,
      revenueDelta: pct(revenue, prevRevenue),
      sparks: {
        total: spark(Math.max(totalNow, 4), 0.2),
        neu: spark(Math.max(newStudents.length, 2), 1.1),
        active: spark(Math.max(active.length, 3), 2.0),
        revenue: spark(Math.max(revenue / 100, 5), 0.7)
      },
      series: revenueSeries(staff, courseIds, days)
    };
  }

  function revenueSeries(staff, courseIds, days) {
    const points = 8;
    const step = Math.max(1, Math.round(days / points));
    const paid = creatorSalesSummary(staff, "all").paidOrdersAll;
    const buckets = Array.from({ length: points }, (_, i) => {
      const end = Date.now() - (points - 1 - i) * step * 86400000;
      const start = end - step * 86400000;
      let revenue = 0;
      paid.forEach((o) => {
        const t = new Date(o.at || 0).getTime();
        if (t >= start && t < end) revenue += creatorShareOf(o); // desk388
      });
      return {
        label: new Date(start + 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        revenue
      };
    });
    return buckets;
  }

  function inrCompact(n) {
    const v = Number(n || 0);
    if (v >= 1e7) return "₹" + (v / 1e7).toFixed(2).replace(/\.00$/, "") + "Cr";
    if (v >= 1e5) return "₹" + (v / 1e5).toFixed(2).replace(/\.00$/, "") + "L";
    if (v >= 1e3) return "₹" + (v / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(money2(v)) ? 0 : 2 });
  }

  function fmtNum(n) {
    return Math.round(Number(n || 0)).toLocaleString("en-IN");
  }

  function sparkSVG(values, color) {
    const w = 88, h = 28, p = 2;
    const max = Math.max(...values, 1);
    const pts = values.map((v, i) => {
      const x = p + (i / Math.max(values.length - 1, 1)) * (w - p * 2);
      const y = h - p - (v / max) * (h - p * 2);
      return `${x},${y}`;
    });
    const fill = `${p},${h - p} ${pts.join(" ")} ${w - p},${h - p}`;
    return `<svg class="crm-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${fill}" fill="${color}22" stroke="none"></polyline>
      <polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"></polyline>
    </svg>`;
  }

  function deltaHTML(d) {
    const n = Number(d);
    if (!Number.isFinite(n) || n === 0) return `<span class="crm-delta flat">0% vs prior</span>`;
    const up = n > 0;
    return `<span class="crm-delta ${up ? "" : "down"}">${up ? "+" : ""}${n}% vs prior</span>`;
  }

  function productionStore(email) {
    // Source of truth: /control staff.contentProduction (admin-editable). CRM is read-only.
    if (typeof AdminCore !== "undefined" && AdminCore.creatorProduction) {
      return AdminCore.creatorProduction(email);
    }
    return { scriptsPending: 0, inEditing: 0, awaitingApproval: 0, videosDelivered: 0 };
  }

  function studioUid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function studioEmailKey(email) {
    return String(email || "creator").trim().toLowerCase();
  }

  function readStudioBucket(key, email) {
    try {
      const all = JSON.parse(localStorage.getItem(key) || "{}");
      const row = all[studioEmailKey(email)];
      return Array.isArray(row) ? row : null;
    } catch {
      return null;
    }
  }

  function writeStudioBucket(key, email, rows) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || "{}"); } catch { all = {}; }
    all[studioEmailKey(email)] = rows;
    localStorage.setItem(key, JSON.stringify(all));
  }

  /** Remote durable studio (scripts + recordings) — SALES KV + R2 via /api/creator/studio. */
  const remoteStudioCache = new Map(); // email -> { scripts, recordings, updatedAt, loaded }

  function studioMediaKey(itemId, filename) {
    const id = String(itemId || studioUid("file")).replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
    const base = String(filename || "file")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^\.+/, "")
      .slice(0, 80) || "file";
    return `creator-studio/${id}/${base}`;
  }

  async function fetchRemoteStudio(email) {
    const mail = studioEmailKey(email);
    const res = await fetch(`/api/creator/studio?creatorEmail=${encodeURIComponent(mail)}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Could not load Creator Studio files");
      err.status = res.status;
      err.code = data.code || "";
      throw err;
    }
    const pack = {
      scripts: Array.isArray(data.scripts) ? data.scripts : [],
      recordings: Array.isArray(data.recordings) ? data.recordings : [],
      updatedAt: data.updatedAt || "",
      loaded: true
    };
    remoteStudioCache.set(mail, pack);
    return pack;
  }

  function remoteStudioCached(email) {
    return remoteStudioCache.get(studioEmailKey(email)) || { scripts: [], recordings: [], loaded: false };
  }

  async function registerRemoteStudioItem(kind, staffEmail, item) {
    const res = await fetch("/api/creator/studio", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        kind,
        creatorEmail: studioEmailKey(staffEmail),
        id: item.id,
        name: item.name,
        size: item.size,
        mime: item.mime,
        mediaKey: item.mediaKey,
        source: item.source || undefined,
        format: item.format || undefined
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Could not save Creator Studio file");
      err.status = res.status;
      err.code = data.code || "";
      throw err;
    }
    remoteStudioCache.set(studioEmailKey(staffEmail), {
      scripts: Array.isArray(data.scripts) ? data.scripts : [],
      recordings: Array.isArray(data.recordings) ? data.recordings : [],
      updatedAt: data.updatedAt || "",
      loaded: true
    });
    return data;
  }

  /** desk375: owner moves a script between Short and Long Video Scripts. */
  async function moveRemoteScript(staffEmail, id, format) {
    const res = await fetch("/api/creator/studio", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ creatorEmail: studioEmailKey(staffEmail), id, format })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Could not move the script");
    remoteStudioCache.set(studioEmailKey(staffEmail), {
      scripts: Array.isArray(data.scripts) ? data.scripts : [],
      recordings: Array.isArray(data.recordings) ? data.recordings : [],
      updatedAt: data.updatedAt || "",
      loaded: true
    });
  }

  async function deleteRemoteStudioItem(kind, staffEmail, id) {
    const res = await fetch("/api/creator/studio", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ kind, creatorEmail: studioEmailKey(staffEmail), id })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Could not delete file");
      err.status = res.status;
      err.code = data.code || "";
      throw err;
    }
    remoteStudioCache.set(studioEmailKey(staffEmail), {
      scripts: Array.isArray(data.scripts) ? data.scripts : [],
      recordings: Array.isArray(data.recordings) ? data.recordings : [],
      updatedAt: data.updatedAt || "",
      loaded: true
    });
    return data;
  }

  /**
   * Best-effort: if this browser still has in-memory blobs for localStorage studio rows,
   * upload them to R2 and register. Metadata-only legacy rows cannot be recovered.
   */
  async function migrateLocalStudioIfPossible(staff) {
    if (!staff?.email) return;
    if (typeof putMediaRemote !== "function") return;
    // Recordings need MEDIA R2; scripts can use SALES KV fallback via /api/media.
    const ready = typeof mediaRemoteReady === "function" ? await mediaRemoteReady().catch(() => false) : false;
    const mail = studioEmailKey(staff.email);
    const jobs = [];
    [
      { key: STUDIO_SCRIPTS_KEY, kind: "scripts" },
      { key: STUDIO_RECORDINGS_KEY, kind: "recordings" }
    ].forEach(({ key, kind }) => {
      const rows = readStudioBucket(key, mail) || [];
      rows.forEach((r) => {
        if (!r || r.demo || isStudioDemoRow(r)) return;
        const entry = studioBlobs.get(r.id);
        if (!entry?.blob) return; // no bytes left — skip (cannot recover)
        jobs.push({ kind, row: r, blob: entry.blob });
      });
    });
    if (!jobs.length) {
      // Clear stale metadata-only local lists so UI does not imply downloadable files.
      try {
        writeStudioBucket(STUDIO_SCRIPTS_KEY, mail, []);
        writeStudioBucket(STUDIO_RECORDINGS_KEY, mail, []);
      } catch { /* ignore */ }
      return;
    }
    for (const job of jobs) {
      try {
        if (job.kind === "recordings" && !ready) continue;
        const id = job.row.id || studioUid(job.kind === "scripts" ? "script" : "rec");
        const mediaKey = studioMediaKey(id, job.row.name || job.blob.name || "file");
        const typed = job.blob.type
          ? job.blob
          : new Blob([job.blob], { type: job.kind === "recordings" ? "video/mp4" : "application/octet-stream" });
        await putMediaRemote(mediaKey, typed);
        await registerRemoteStudioItem(job.kind, mail, {
          id,
          name: job.row.name || typed.name || "file",
          size: typed.size || job.row.size || 0,
          mime: typed.type || job.row.mime || "application/octet-stream",
          mediaKey,
          source: "migrated"
        });
      } catch { /* skip failed migrate row */ }
    }
    try {
      writeStudioBucket(STUDIO_SCRIPTS_KEY, mail, []);
      writeStudioBucket(STUDIO_RECORDINGS_KEY, mail, []);
    } catch { /* ignore */ }
  }

  function rememberBlob(id, blob, preferredName) {
    const prev = studioBlobs.get(id);
    if (prev?.url) {
      try { URL.revokeObjectURL(prev.url); } catch { /* ignore */ }
    }
    const file = blob instanceof File
      ? blob
      : new File([blob], preferredName || "file", { type: blob.type || "application/octet-stream" });
    const url = URL.createObjectURL(file);
    studioBlobs.set(id, { blob: file, url });
    return url;
  }

  function blobUrlFor(id) {
    return studioBlobs.get(id)?.url || "";
  }

  function ensureDemoBlob(id, name, mime, text) {
    if (studioBlobs.has(id)) return blobUrlFor(id);
    const body = text || `Bizgarh demo file: ${name}`;
    return rememberBlob(id, new Blob([body], { type: mime || "text/plain" }), name);
  }

  function isVideoFile(file) {
    const name = String(file?.name || "").toLowerCase();
    const type = String(file?.type || "").toLowerCase();
    if (type.startsWith("video/")) return true;
    return /\.(mp4|webm|mov|m4v|avi|mkv|ogv)$/.test(name);
  }

  function isScriptFile(file) {
    const name = String(file?.name || "").toLowerCase();
    const type = String(file?.type || "").toLowerCase().split(";")[0];
    if (/\.pdf$/i.test(name) || type === "application/pdf") return true;
    if (/\.docx$/i.test(name) || type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return true;
    if (/\.doc$/i.test(name) || type === "application/msword") return true;
    return false;
  }

  /** Logical mime for KV index (Word kept even when R2 upload uses octet-stream). */
  function scriptLogicalMime(file) {
    const name = String(file?.name || "").toLowerCase();
    const type = String(file?.type || "").toLowerCase().split(";")[0];
    if (type === "application/pdf" || /\.pdf$/i.test(name)) return "application/pdf";
    if (type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(name)) {
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
    if (type === "application/msword" || /\.doc$/i.test(name)) return "application/msword";
    return "application/octet-stream";
  }

  /** /api/media only accepts video/audio/pdf/image/octet-stream — coerce Word to octet-stream. */
  function scriptUploadMime(logicalMime) {
    const t = String(logicalMime || "").toLowerCase();
    if (t === "application/pdf") return "application/pdf";
    return "application/octet-stream";
  }

  function canOwnerPostScripts() {
    return isOwnerDesk() && ownerHasFullEdit();
  }

  async function scriptUploadMaxBytes() {
    if (typeof mediaRemoteReady !== "function") return SCRIPT_KV_FALLBACK_MAX_BYTES;
    const ready = await mediaRemoteReady().catch(() => false);
    return ready ? SCRIPT_MAX_BYTES : SCRIPT_KV_FALLBACK_MAX_BYTES;
  }

  /** Upload script bytes via /api/media — uses R2 when bound, else SALES KV for creator-studio/* keys. */
  async function putStudioScriptRemote(mediaKey, typed, onProgress) {
    if (typeof putMediaRemote !== "function") {
      throw new Error("Media upload is not available in this build");
    }
    return putMediaRemote(mediaKey, typed, onProgress);
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return v + " B";
    if (v < 1024 * 1024) return (v / 1024).toFixed(1).replace(/\.0$/, "") + " KB";
    return (v / (1024 * 1024)).toFixed(1).replace(/\.0$/, "") + " MB";
  }

  function isStudioDemoRow(r) {
    if (!r || typeof r !== "object") return true;
    if (r.demo) return true;
    const id = String(r.id || "");
    // Legacy V1 seeds often omitted demo:true (esp. editing queue).
    if (/^(eq|script|rec|lib)_demo/i.test(id) || /_demo_/i.test(id)) return true;
    return false;
  }

  function studioRealRows(key, email) {
    const existing = readStudioBucket(key, email);
    if (!existing) {
      writeStudioBucket(key, email, []);
      return [];
    }
    const real = existing.filter((r) => !isStudioDemoRow(r));
    if (real.length !== existing.length) writeStudioBucket(key, email, real);
    return real;
  }

  function studioScripts(email) {
    const remote = remoteStudioCached(email);
    if (remote.loaded) return remote.scripts.slice();
    return studioRealRows(STUDIO_SCRIPTS_KEY, email);
  }

  /* desk375: Scripts is two pages — Short Video Scripts and Long Video Scripts. */
  const SCRIPT_VIEWS = {
    scripts: { format: "short", title: "Short Video Scripts", other: "Long" },
    "long-scripts": { format: "long", title: "Long Video Scripts", other: "Short" }
  };

  function isScriptsView(view) {
    return Object.prototype.hasOwnProperty.call(SCRIPT_VIEWS, view);
  }

  function scriptsPage() {
    return SCRIPT_VIEWS[isScriptsView(currentView()) ? currentView() : "scripts"];
  }

  /** The scripts of the page on screen (short or long). */
  function pageScripts(email) {
    const { format } = scriptsPage();
    return studioScripts(email).filter((r) => (r.format === "long" ? "long" : "short") === format);
  }

  function studioRecordings(email) {
    const remote = remoteStudioCached(email);
    if (remote.loaded) return remote.recordings.slice();
    return studioRealRows(STUDIO_RECORDINGS_KEY, email);
  }

  /* ---------- Editing Queue / Content Library from the editor workflow (desk329) ----------
   * These used to read browser localStorage only, so nothing the team did ever showed up.
   * They now read /api/editor/workflow (the same items Lucky / editors move through review),
   * scoped to this creator. */
  const workflowCache = new Map(); // email -> { items, loaded, error }
  // desk336: the only four main statuses. "Changes required" is feedback on the item, not a status.
  const WORKFLOW_STATUS_LABEL = {
    under_review: "Under Review",
    editing: "Editing",
    post_review: "Post Review", // desk345: Lucky uploaded the edit; the Main Admin checks it
    client_review: "Client Review",
    completed: "Completed"
  };

  function workflowCached(email) {
    return workflowCache.get(studioEmailKey(email)) || { items: [], loaded: false };
  }

  async function fetchWorkflowFor(email) {
    const mail = studioEmailKey(email);
    const res = await fetch("/api/editor/workflow", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Could not load the editing workflow");
      err.status = res.status;
      throw err;
    }
    const items = (Array.isArray(data.items) ? data.items : [])
      .filter((x) => x && studioEmailKey(x.creatorEmail) === mail)
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    const autoEdits = (Array.isArray(data.autoEdits) ? data.autoEdits : [])
      .filter((x) => x && studioEmailKey(x.creatorEmail) === mail);
    const pack = { items, autoEdits, loaded: true };
    workflowCache.set(mail, pack);
    return pack;
  }

  function latestCut(x) {
    const v = Array.isArray(x && x.versions) ? x.versions : [];
    return v[v.length - 1] || null;
  }

  function studioQueue(email) {
    const wf = workflowCached(email);
    if (!wf.loaded) return [];
    return wf.items.map((x) => ({
      ...x,
      statusKey: x.status,
      status: WORKFLOW_STATUS_LABEL[x.status] || String(x.status || "under_review").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), // desk346
      cut: latestCut(x),
      updatedAt: x.updatedAt || x.createdAt || ""
    }));
  }

  /** Content Library: videos the Main Admin marked Completed, with their final file + metadata, and
   * (desk384) the Auto Edit videos they approved. One that was also Completed shows once, as Completed. */
  function studioLibrary(email) {
    const wf = workflowCached(email);
    if (!wf.loaded) return [];
    const completed = wf.items
      .filter((x) => x.status === "completed")
      .map((x) => {
        const cut = latestCut(x);
        const meta = x.meta || {};
        return {
          id: x.id,
          title: meta.title || x.title,
          caption: meta.description || x.note || "",
          hashtags: Array.isArray(meta.hashtags) ? meta.hashtags : [],
          videoUrl: (cut && cut.videoUrl) || x.videoUrl || "",
          updatedAt: x.completedAt || x.updatedAt || x.createdAt || ""
        };
      });
    const files = new Set(completed.map((r) => r.videoUrl));
    const auto = (wf.autoEdits || []).filter((x) => !files.has(x.videoUrl)).map((x) => ({
      id: x.id,
      title: x.title,
      caption: x.caption || "",
      hashtags: [],
      videoUrl: x.videoUrl,
      tag: `Auto Edit · ${x.label} · Round ${x.round}`,
      old: !x.latest,
      updatedAt: x.readyAt || ""
    }));
    return completed.concat(auto).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  function isSameOriginMedia(url) {
    return /^\/api\/(media|creator\/studio)\b/.test(String(url || ""));
  }

  /* ---------- Live refresh for the four Creator Studio views (desk329) ----------
   * Re-fetch while a studio view is open (every 10s, on focus, and right after opening it)
   * and repaint only when the data actually changed, so uploads/deletes from Control,
   * the creator, or editors show up without a page refresh. */
  const STUDIO_VIEWS = new Set(["scripts", "long-scripts", "recording-submissions", "editing-queue", "content-library", "review-approval"]);
  let studioRefreshBusy = false;

  function studioFingerprint(view, email) {
    if (isScriptsView(view) || view === "recording-submissions") {
      const c = remoteStudioCached(email);
      const rows = isScriptsView(view) ? c.scripts : c.recordings;
      return (c.loaded ? "1" : "0") + "|" + (rows || []).map((r) => r.id + (r.format || "")).join(",");
    }
    const wf = workflowCached(email);
    return (wf.loaded ? "1" : "0") + "|" + (wf.items || []).map((x) => `${x.id}:${x.status}:${x.updatedAt}`).join(",")
      + "|" + (wf.autoEdits || []).map((x) => `${x.id}:${x.latest}:${x.title}:${x.caption}`).join(",");
  }

  function studioBusy() {
    if (anyUploadRunning()) return true;
    if (pendingScriptFiles.length) return true;
    if (document.getElementById("crmScriptViewer")) return true;
    // desk336: never repaint the Editing Queue under someone typing feedback or watching a preview.
    if (document.querySelector(".crm-eq-table details[open], .crm-eq-meta")) {
      const a = document.activeElement;
      if (document.querySelector(".crm-eq-table details[open]")) return true;
      if (a && a.closest && a.closest(".crm-eq-meta")) return true;
    }
    return false;
  }

  async function refreshStudioView(opts) {
    const app = isOwnerDesk() ? ownerMode.host?.querySelector("#crmApp") : $("#crmApp");
    if (!app || app.classList.contains("crm-hidden")) return; // CRM not on screen
    const view = currentView();
    if (!STUDIO_VIEWS.has(view) || studioRefreshBusy) return;
    const s = session();
    if (!s || !s.email) return;
    if (usesLuckyStudio(s)) return; // Lucky Studio has its own views
    if (!(opts && opts.force) && studioBusy()) return;
    studioRefreshBusy = true;
    try {
      const before = studioFingerprint(view, s.email);
      if (isScriptsView(view) || view === "recording-submissions") await fetchRemoteStudio(s.email);
      else await fetchWorkflowFor(s.email);
      if (currentView() !== view || session()?.email !== s.email) return;
      if (studioFingerprint(view, s.email) !== before && !studioBusy()) renderView(view);
    } catch { /* keep showing the last good data */ } finally {
      studioRefreshBusy = false;
    }
  }

  function downloadStudioBlob(id, fallbackName, downloadPath) {
    if (downloadPath) {
      const a = document.createElement("a");
      a.href = downloadPath;
      a.rel = "noopener";
      a.download = fallbackName || "download";
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    const entry = studioBlobs.get(id);
    if (!entry) {
      alert("This file is not available to download (legacy browser-only uploads cannot be recovered).");
      return;
    }
    const a = document.createElement("a");
    a.href = entry.url;
    a.download = entry.blob.name || fallbackName || "download";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------- Script viewer (PDF inline, DOCX via mammoth, DOC → download) ---------- */
  const SCRIPTS_LEAD = "Scripts are provided by the Bizgarh team and are available for viewing and downloading only.";
  const MAMMOTH_SRC = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js";
  let mammothLoading = null;
  let scriptViewerUrl = "";

  function loadMammoth() {
    if (window.mammoth) return Promise.resolve(window.mammoth);
    if (mammothLoading) return mammothLoading;
    mammothLoading = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = MAMMOTH_SRC;
      el.async = true;
      el.onload = () => (window.mammoth ? resolve(window.mammoth) : reject(new Error("Word viewer failed to load")));
      el.onerror = () => { mammothLoading = null; reject(new Error("Word viewer failed to load")); };
      document.head.appendChild(el);
    });
    return mammothLoading;
  }

  async function fetchScriptBlob(id, downloadPath) {
    if (downloadPath) {
      const url = downloadPath + (downloadPath.includes("?") ? "&" : "?") + "download=0";
      const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 404 ? "This script could not be found." : "Could not open this script.");
      return res.blob();
    }
    const entry = studioBlobs.get(id);
    if (!entry) throw new Error("This file is not available (legacy browser-only uploads cannot be recovered).");
    return entry.blob;
  }

  function scriptKind(name, type) {
    const n = String(name || "").toLowerCase();
    const t = String(type || "").toLowerCase();
    if (t === "application/pdf" || /\.pdf$/.test(n)) return "pdf";
    if (/wordprocessingml/.test(t) || /\.docx$/.test(n)) return "docx";
    if (t === "application/msword" || /\.doc$/.test(n)) return "doc";
    return "other";
  }

  function onScriptViewerKey(e) {
    if (e.key === "Escape") closeScriptViewer();
  }

  function closeScriptViewer() {
    $("#crmScriptViewer")?.remove();
    document.removeEventListener("keydown", onScriptViewerKey);
    if (scriptViewerUrl) {
      URL.revokeObjectURL(scriptViewerUrl);
      scriptViewerUrl = "";
    }
  }

  function setScriptViewerBody(html) {
    const body = $("#crmScriptViewerBody");
    if (body) body.innerHTML = html;
  }

  /** desk413: the name printed small at the top of every page; Lucky's page passes the creator's own. */
  function scriptCreatorName(given) {
    if (given) return String(given).trim();
    const s = session();
    if (!s) return "";
    const linked = linkedControlStaff(s) || s;
    return String(profileExtras(s.email).name || linked.name || s.name || "").trim();
  }

  const PDF_LIB_SRC = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";
  let pdfLibLoading = null;

  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (pdfLibLoading) return pdfLibLoading;
    pdfLibLoading = new Promise((resolve, reject) => {
      const fail = () => { pdfLibLoading = null; reject(new Error("PDF library failed to load")); };
      const el = document.createElement("script");
      el.src = PDF_LIB_SRC;
      el.async = true;
      el.onload = () => (window.PDFLib ? resolve(window.PDFLib) : fail());
      el.onerror = fail;
      document.head.appendChild(el);
    });
    return pdfLibLoading;
  }

  /** The name as a small picture, so a name in any script (Hindi too) comes out right. */
  function nameImage(name) {
    const px = 48;
    const font = `600 ${px}px system-ui,-apple-system,"Segoe UI",sans-serif`;
    const canvas = document.createElement("canvas");
    let ctx = canvas.getContext("2d");
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(name).width) + 8;
    canvas.height = Math.ceil(px * 1.4);
    ctx = canvas.getContext("2d");
    ctx.font = font;
    ctx.fillStyle = "#fff"; // a white label, so the name also reads on dark pages
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#4b5563";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 4, canvas.height / 2);
    return { url: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
  }

  async function addNameToPdf(blob, name) {
    const { PDFDocument, degrees } = await loadPdfLib();
    const pdf = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
    const pic = nameImage(name);
    const img = await pdf.embedPng(pic.url);
    const height = 12.6; // 9pt letters
    const width = height * pic.ratio;
    const left = 45;
    const down = 18 + height;
    pdf.getPages().forEach((page) => {
      const box = page.getCropBox();
      const turn = ((page.getRotation().angle % 360) + 360) % 360;
      const [x, y] = turn === 90 ? [box.x + down, box.y + left]
        : turn === 180 ? [box.x + box.width - left, box.y + down]
          : turn === 270 ? [box.x + box.width - down, box.y + box.height - left]
            : [box.x + left, box.y + box.height - down];
      page.drawImage(img, { x, y, width, height, rotate: degrees(turn) });
    });
    return pdf.save();
  }

  /** A PDF that can't be changed (locked, or no network for the library) opens as it is. */
  async function pdfWithName(blob, name) {
    if (!name) return blob;
    try {
      const late = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 25000));
      return await Promise.race([addNameToPdf(blob, name), late]);
    } catch (err) {
      console.warn("Script PDF opened without the creator's name:", err);
      return blob;
    }
  }

  /** desk390: print the script on screen (Word or PDF) without downloading it. */
  function printOpenScript() {
    const frame = document.querySelector("#crmScriptViewerBody .crm-script-frame");
    if (!frame) return;
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      // A browser that shows the PDF in its own viewer: open it in a tab, where it can be printed.
      if (!scriptViewerUrl || !window.open(scriptViewerUrl, "_blank")) alert("Printing is not available here. Please use Download.");
    }
  }

  /** Print appears once the script itself has loaded. */
  function showScriptPrint(frame) {
    frame.addEventListener("load", () => {
      const btn = document.querySelector("[data-script-print]");
      if (btn && frame.isConnected) btn.style.display = "";
    }, { once: true });
  }

  async function openScriptViewer(id, name, downloadPath, creatorName) {
    closeScriptViewer();
    const who = scriptCreatorName(creatorName);
    const overlay = document.createElement("div");
    overlay.id = "crmScriptViewer";
    overlay.className = "crm-course-overlay crm-script-viewer-overlay";
    // A plain link works on every page (Lucky Studio doesn't bind the CRM click handlers).
    const dlBtn = downloadPath
      ? `<a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(downloadPath)}" download="${esc(name || "script")}" rel="noopener" style="text-decoration:none">Download</a>`
      : `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-studio-dl="scripts" data-id="${esc(id)}" data-name="${esc(name)}">Download</button>`;
    overlay.innerHTML = `
      <div class="crm-course-popup crm-script-viewer" role="dialog" aria-modal="true" aria-label="${esc(name || "Script")}">
        <header class="crm-course-popup-head">
          <div class="crm-script-viewer-title">
            <h2 title="${esc(name)}">${esc(name || "Script")}</h2>
            ${who ? `<span data-script-creator>${esc(who)}</span>` : ""}
          </div>
          <div class="crm-file-actions">
            <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-script-print style="display:none">Print</button>
            ${dlBtn}
            <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-script-viewer-close>Close</button>
          </div>
        </header>
        <div class="crm-script-viewer-body" id="crmScriptViewerBody"><div class="crm-file-empty">Loading script…</div></div>
      </div>`;
    overlay.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("[data-script-print]")) { printOpenScript(); return; }
      if (e.target === overlay || (e.target instanceof Element && e.target.closest("[data-script-viewer-close]"))) closeScriptViewer();
    });
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onScriptViewerKey);
    try {
      const blob = await fetchScriptBlob(id, downloadPath);
      if (!$("#crmScriptViewer")) return;
      const kind = scriptKind(name, blob.type);
      if (kind === "pdf") {
        const file = await pdfWithName(blob, who);
        if (!overlay.isConnected) return;
        scriptViewerUrl = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
        setScriptViewerBody(`<iframe class="crm-script-frame" title="${esc(name)}"></iframe>`);
        const pdf = $("#crmScriptViewerBody .crm-script-frame");
        showScriptPrint(pdf);
        pdf.src = scriptViewerUrl;
        return;
      }
      if (kind === "docx") {
        const mammoth = await loadMammoth();
        const out = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
        if (!$("#crmScriptViewer")) return;
        const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(String(name || "Script").replace(/\.docx$/i, ""))}</title><style>
          body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2937;background:#fff;margin:0;padding:28px 32px;max-width:820px}
          img{max-width:100%;height:auto} table{border-collapse:collapse} td,th{border:1px solid #d1d5db;padding:4px 8px}
          .sheet,.sheet>*>tr>td{display:block;border:0;padding:0}
          .sheet>tfoot{display:none}
          .sheet>thead>tr>td{font-size:12px;line-height:1.2;font-weight:600;color:#4b5563;padding-bottom:14px}
          /* desk391: with no page margin the browser has no room for its date, title and link lines;
             the empty head and foot rows repeat on every page and give the paper its margin. */
          @page{margin:0}
          @media print{
            body{padding:0;max-width:none}
            .sheet{display:table;width:100%}
            .sheet>*>tr>td{display:table-cell;padding:0 16mm}
            .sheet>thead{display:table-header-group} .sheet>tfoot{display:table-footer-group}
            .sheet>thead>tr>td,.sheet>tfoot>tr>td{height:15mm}
            .sheet>thead>tr>td{vertical-align:top;padding-top:6mm;padding-bottom:0;box-sizing:border-box;font-size:9pt}
          }
        </style></head><body><table class="sheet"><thead><tr><td>${esc(who)}</td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>${out.value || "<p>This document is empty.</p>"}</td></tr></tbody></table></body></html>`;
        const frame = document.createElement("iframe");
        frame.className = "crm-script-frame";
        frame.title = name || "Script";
        // Scripts stay blocked; these two only let this page open the print window.
        frame.setAttribute("sandbox", "allow-same-origin allow-modals");
        showScriptPrint(frame);
        frame.srcdoc = doc;
        const body = $("#crmScriptViewerBody");
        if (body) { body.innerHTML = ""; body.appendChild(frame); }
        return;
      }
      setScriptViewerBody(`<div class="crm-file-empty">Older .doc files can't be previewed in the browser. Use Download to open it in Word.</div>`);
    } catch (err) {
      setScriptViewerBody(`<div class="crm-file-empty">${esc(err && err.message ? err.message : "Could not open this script.")} You can still use Download.</div>`);
    }
  }

  function dropzoneHTML(kind, accept, hint, opts) {
    const multi = opts && opts.multiple === false ? "" : " multiple";
    return `<div class="crm-dropzone" data-studio-drop="${esc(kind)}" tabindex="0" role="button" aria-label="${esc(hint)}">
      <input type="file" class="crm-drop-input" data-studio-file="${esc(kind)}" accept="${esc(accept)}"${multi} hidden>
      <div class="crm-drop-visual">
        <span class="crm-drop-ico">${icon(kind === "recordings" ? "clapper" : "file")}</span>
        <strong>Drag &amp; drop files here</strong>
        <p>${esc(hint)}</p>
        <button type="button" class="crm-btn crm-btn-ghost crm-drop-browse" data-studio-browse="${esc(kind)}" style="width:auto;padding:8px 14px">Browse files</button>
      </div>
    </div>`;
  }

  function scriptPendingHTML() {
    const status = `<p class="crm-muted" id="crmStudioScriptStatus" aria-live="polite"></p>`;
    if (!pendingScriptFiles.length) return status;
    const names = pendingScriptFiles.map((f) => f.name || "script").join(", ");
    const sizeLabel = pendingScriptFiles.length === 1
      ? fmtBytes(pendingScriptFiles[0].size)
      : `${pendingScriptFiles.length} files · ${fmtBytes(pendingScriptFiles.reduce((n, f) => n + (Number(f.size) || 0), 0))}`;
    return `<div class="crm-file-row crm-drop-pending" id="crmStudioScriptPending">
      <div class="crm-file-meta">
        <b title="${esc(names)}">${esc(names)}</b>
        <span>${esc(sizeLabel)} · ready to post</span>
      </div>
      <div class="crm-file-actions">
        <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-studio-script-post style="width:auto">Post script</button>
        <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-studio-script-cancel>Cancel</button>
      </div>
    </div>${status}`;
  }

  function fileListHTML(kind, rows) {
    if (!rows.length) {
      const empty = kind === "scripts"
        ? (canOwnerPostScripts()
          ? `No ${scriptsPage().format} video scripts yet — post a PDF or Word file for this creator.`
          : `No ${scriptsPage().format} video scripts yet — the Bizgarh team will share files here.`)
        : kind === "study"
          ? "No study materials yet — drop a PDF, DOC, or image to get started."
          : "No files yet — drop a video to get started.";
      return `<div class="crm-file-empty">${empty}</div>`;
    }
    return `<ul class="crm-file-list">${rows.map((r) => {
      const when = r.uploadedAt ? fmtDate(r.uploadedAt) : "—";
      const fromControl = r.source === "control" || r.readOnly;
      const badge = fromControl ? " · from Control" : (r.demo ? " · demo" : "");
      const ownerCanDelControl = fromControl && kind === "scripts" && canOwnerPostScripts();
      const delBtn = fromControl && !ownerCanDelControl
        ? ""
        : `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm crm-btn-danger" data-studio-del="${esc(kind)}" data-id="${esc(r.id)}">Delete</button>`;
      const dlPath = r.downloadPath ? ` data-download-path="${esc(r.downloadPath)}"` : "";
      const viewBtn = kind === "scripts"
        ? `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-studio-view data-id="${esc(r.id)}" data-name="${esc(r.name)}"${dlPath}>View</button>`
        : "";
      const moveBtn = kind === "scripts" && canOwnerPostScripts()
        ? `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-script-move="${r.format === "long" ? "short" : "long"}" data-id="${esc(r.id)}">Move to ${scriptsPage().other}</button>`
        : "";
      const uploaded = kind === "recordings" ? `<em class="crm-file-ok">Uploaded</em>` : "";
      const watch = kind === "recordings" && r.downloadPath ? eqPreviewHTML(r.downloadPath, "Watch") : "";
      return `<li class="crm-file-row" data-studio-row="${esc(r.id)}">
        <div class="crm-file-meta">
          <b title="${esc(r.name)}">${esc(r.name)}</b>
          <span>${uploaded}${esc(fmtBytes(r.size))} · ${esc(when)}${badge}</span>
        </div>
        <div class="crm-file-actions">
          ${viewBtn}${watch}
          <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-studio-dl="${esc(kind)}" data-id="${esc(r.id)}" data-name="${esc(r.name)}"${dlPath}>Download</button>
          ${moveBtn}
          ${delBtn}
        </div>
      </li>`;
    }).join("")}</ul>`;
  }

  function renderScripts(root, s) {
    const cached = remoteStudioCached(s.email);
    const rows = pageScripts(s.email);
    const ownerPost = canOwnerPostScripts();
    const uploadBlock = ownerPost
      ? `${dropzoneHTML("scripts", SCRIPT_ACCEPT, SCRIPT_HINT, { multiple: true })}
        <div class="crm-studio-script-pending-wrap">${scriptPendingHTML()}</div>
        <div id="crmStudioScriptUpload" aria-live="polite">${uploadPanelHTML("scripts")}</div>`
      : "";
    root.innerHTML = `<div class="crm-panel-view crm-studio">
      <section class="crm-section">
        <div class="crm-section-head">
          <div>
            <h3>${scriptsPage().title}</h3>
            <p>${esc(SCRIPTS_LEAD)}</p>
          </div>
          <span class="crm-studio-count">${cached.loaded ? rows.length : "…"} file${rows.length === 1 ? "" : "s"}</span>
        </div>
        ${uploadBlock}
        <div class="crm-file-panel" id="crmStudioScriptsList">${cached.loaded ? fileListHTML("scripts", rows) : `<div class="crm-file-empty">Loading scripts…</div>`}</div>
      </section>
    </div>`;
    if (!cached.loaded) {
      fetchRemoteStudio(s.email)
        .then(() => { if (session()?.email === s.email && isScriptsView(currentView())) renderScripts(root, s); })
        .catch(() => {
          const panel = $("#crmStudioScriptsList");
          if (panel) panel.innerHTML = `<div class="crm-file-empty">Could not load scripts. Refresh and try again.</div>`;
        });
    }
  }

  /* ---------- desk381: unfinished recording uploads ----------
   * Each video is remembered (which parts are up, or that only the save is left) until it is in
   * Recording Submissions. Choosing the same video again continues it, even after the phone closed
   * the page. The server drops unfinished parts after 7 days. */
  const UNFINISHED_KEY = "bizgarhRecUploads";
  const unfinishedActive = new Set();

  function unfinishedAll() {
    try {
      const all = JSON.parse(localStorage.getItem(UNFINISHED_KEY) || "{}") || {};
      for (const k of Object.keys(all)) if (!(Date.now() - all[k].at < 6 * 86400000)) delete all[k];
      return all;
    } catch { return {}; }
  }

  function saveUnfinished(fp, row) {
    if (!fp) return;
    const all = unfinishedAll();
    if (row) all[fp] = { ...all[fp], ...row, at: Date.now() };
    else {
      delete all[fp];
      dropSavedVideo(fp);
    }
    try { localStorage.setItem(UNFINISHED_KEY, JSON.stringify(all)); } catch { /* private mode: no resume */ }
  }

  /** Same creator + same bytes (size, start, middle, end) = same video. "" when it can't be told. */
  async function videoFingerprint(file, email) {
    try {
      const n = 256 * 1024;
      const mid = Math.max(0, Math.floor(file.size / 2) - n / 2);
      const bytes = await new Blob([
        `${studioEmailKey(email)}|${file.size}|`, file.slice(0, n), file.slice(mid, mid + n), file.slice(Math.max(0, file.size - n))
      ]).arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
    } catch { return ""; }
  }

  /* ---------- desk382: the chosen videos are kept on the phone until they are uploaded ----------
   * If the phone closes the page, the CRM continues them by itself; nothing is chosen again. */
  const savedVideoKey = (fp) => "rec-upload:" + fp;

  function dropSavedVideo(fp) {
    if (typeof delVideoBlob === "function") delVideoBlob(savedVideoKey(fp)).catch(() => {});
  }

  /** The record of this video; made on first use, so its id and storage key never change. */
  function unfinishedRecord(fp, file, mail) {
    const found = fp ? unfinishedAll()[fp] : null;
    if (found && found.item) return found;
    const id = studioUid("rec");
    const row = {
      email: mail,
      item: {
        id,
        name: file.name || "take.mp4",
        size: file.size || 0,
        mime: file.type || "video/mp4",
        mediaKey: studioMediaKey(id, file.name || "take.mp4")
      }
    };
    saveUnfinished(fp, row);
    return row;
  }

  /** Save a batch on the phone, one by one, while it uploads. `open(i)`: is video i still to be uploaded? */
  async function keepVideosOnPhone(files, mail, open) {
    if (typeof putVideoBlob !== "function") return;
    for (let i = 0; i < files.length; i += 1) {
      const fp = await videoFingerprint(files[i], mail);
      if (!fp || !open(i) || unfinishedRecord(fp, files[i], mail).saved) continue;
      try {
        await putVideoBlob(savedVideoKey(fp), files[i]);
        if (unfinishedAll()[fp]) saveUnfinished(fp, { saved: true });
        else dropSavedVideo(fp); // uploaded or cancelled meanwhile
      } catch { dropSavedVideo(fp); /* no room: this one has to be chosen again after a reload */ }
    }
  }

  const UPLOAD_LOCK = "bizgarh-recording-upload";
  async function uploadingInOtherTab() {
    try { return (await navigator.locks.query()).held.some((l) => l.name === UPLOAD_LOCK); } catch { return false; }
  }

  /** The copy of this video kept on the phone, or null. */
  async function savedVideoFile(fp, item) {
    const blob = await getVideoBlob(savedVideoKey(fp)).catch(() => null);
    return blob && blob.size === item.size ? new File([blob], item.name, { type: item.mime }) : null;
  }

  /** Once per page: continue the videos that were cut off when the page last closed. */
  const resumedFor = new Set();
  async function resumeSavedVideos(staff) {
    const mail = studioEmailKey(staff && staff.email);
    if (!mail || resumedFor.has(mail) || uploads.recordings) return;
    resumedFor.add(mail);
    if (typeof getVideoBlob !== "function") return;
    const rows = Object.entries(unfinishedAll()).filter(([, r]) => r.email === mail && r.saved && !r.uploaded);
    if (!rows.length || await uploadingInOtherTab()) return;
    const files = [];
    for (const [fp, r] of rows) {
      const file = await savedVideoFile(fp, r.item);
      if (file) files.push(file);
      else saveUnfinished(fp, { saved: false });
    }
    if (typeof mediaPageAwake === "function") await mediaPageAwake();
    if (files.length && !uploads.recordings && studioEmailKey(session()?.email) === mail) addStudioFiles("recordings", files, staff);
    else paintUpload("recordings");
  }

  /** Line under the upload box: is the upload safe with the screen off? Outside the rows, so a tap is never lost. */
  function uploadAwakeHTML() {
    if (!uploads.recordings) return "";
    if (typeof mediaUploadAwake === "function" && !mediaUploadAwake()) {
      return `<button type="button" class="crm-btn crm-btn-primary crm-upload-awake">Tap here to keep the upload running</button>`;
    }
    return `<p class="crm-upload-progress-note">You can lock the phone — the upload goes on. Just don't close this page or the browser. If the phone still stops it, it continues from the same place when you open this page again.</p>`;
  }

  function paintUploadAwake() {
    const box = $("#crmUploadAwake");
    const html = uploadAwakeHTML();
    if (box && box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
  }
  window.addEventListener("bizgarh:upload-awake", paintUploadAwake);

  /** Add an uploaded video to Recording Submissions; safe to repeat (same id). */
  async function registerRecording(email, item) {
    for (let tries = 0; ; tries += 1) {
      try {
        return await registerRemoteStudioItem("recordings", email, item);
      } catch (err) {
        const st = Number(err && err.status) || 0;
        if ((st && st < 500 && st !== 409 && st !== 429) || tries >= 6) throw err;
        await new Promise((done) => setTimeout(done, Math.min(8000, 1000 * 2 ** tries)));
        if (typeof mediaPageAwake === "function") await mediaPageAwake();
      }
    }
  }

  /** Videos that went up completely but were never saved to the list (page closed in between). */
  async function finishUploadedRecordings(staff) {
    const mail = studioEmailKey(staff.email);
    for (const [fp, row] of Object.entries(unfinishedAll())) {
      if (!row.uploaded || row.email !== mail || unfinishedActive.has(fp)) continue;
      unfinishedActive.add(fp);
      try {
        await registerRecording(staff.email, row.item);
        saveUnfinished(fp, null);
        failedRecordings = failedRecordings.filter((f) => f.fp !== fp);
        if (session()?.email === staff.email && currentView() === "recording-submissions") {
          paintStudioList("recordings", staff);
          paintUpload("recordings");
        }
      } catch { /* tried again when the page opens next */ } finally { unfinishedActive.delete(fp); }
    }
  }

  // Videos of the last batch that did not make it: they stay on screen with "Try again".
  let failedRecordings = []; // [{ file, fp, name, size, error, email }]

  function unfinishedHTML(email) {
    const mail = studioEmailKey(email);
    const failed = failedRecordings.filter((f) => f.email === mail);
    const rows = failed.map((f) => `<li class="crm-upload-row is-error">
      <div class="crm-upload-progress-head"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${f.uploaded ? "Not saved yet" : "Not uploaded"}</span></div>
      <div class="crm-upload-progress-meta">${esc(f.error)}</div>
    </li>`);
    if (!failed.length) {
      Object.values(unfinishedAll()).filter((r) => r.email === mail && r.item).forEach((r) => {
        if (r.uploaded) { // desk399: never out of sight until it is in the list below
          rows.push(`<li class="crm-upload-row is-saving">
            <div class="crm-upload-progress-head"><b title="${esc(r.item.name)}">${esc(r.item.name)}</b><span>Uploaded</span></div>
            <div class="crm-upload-progress-meta">Adding it to your list. No need to upload it again.</div>
          </li>`);
          return;
        }
        const pct = Math.floor((r.frac || 0) * 100);
        rows.push(`<li class="crm-upload-row is-queued">
          <div class="crm-upload-progress-head"><b title="${esc(r.item.name)}">${esc(r.item.name)}</b><span>Stopped at ${pct}%</span></div>
          <div class="crm-upload-progress-meta">${r.saved ? "Continues by itself in a moment." : `Choose this video again to continue from ${pct}%.`}</div>
        </li>`);
      });
    }
    if (!rows.length) return "";
    const removable = failed.length || Object.values(unfinishedAll()).some((r) => r.email === mail && !r.uploaded);
    const buttons = failed.length
      ? `<button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-upload-retry>Try again</button>`
      : "";
    return `<div class="crm-upload-progress">
      <div class="crm-upload-progress-head"><b>Unfinished uploads</b>${buttons}${removable ? `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-upload-dismiss>Remove</button>` : ""}</div>
      <ul class="crm-upload-rows">${rows.join("")}</ul>
    </div>`;
  }

  document.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const s = t && t.closest("[data-upload-retry], [data-upload-dismiss]") ? session() : null;
    if (!s) return;
    const mail = studioEmailKey(s.email);
    const mine = failedRecordings.filter((f) => f.email === mail);
    if (t.closest("[data-upload-retry]")) {
      if (uploads.recordings) return;
      addStudioFiles("recordings", mine.map((f) => f.file), s);
      return;
    }
    if (!confirm("Remove these unfinished uploads? Videos already in the list below are not affected.")) return;
    failedRecordings = failedRecordings.filter((f) => f.email !== mail);
    Object.entries(unfinishedAll()).forEach(([fp, r]) => { if (r.email === mail && !r.uploaded) saveUnfinished(fp, null); });
    paintUpload("recordings");
  });

  /* ---------- Per-file upload progress (desk330) ----------
   * Recordings and Control script posts show one row per file (name, %, bar, MB), and files
   * upload a few at a time so every row moves. State survives re-renders while it runs. */
  const uploads = { recordings: null, scripts: null }; // kind -> { files: [{ name, size, loaded, state, error }] }
  const UPLOAD_BOX = { recordings: "crmStudioRecUpload", scripts: "crmStudioScriptUpload" };
  const UPLOAD_NOUN = { recordings: ["video", "videos"], scripts: ["script", "scripts"] };

  function anyUploadRunning() {
    return !!(uploads.recordings || uploads.scripts);
  }

  function uploadRowHTML(f, kind, i) {
    const pct = f.state === "done" || f.state === "saving"
      ? 100
      : (f.size ? Math.min(100, Math.floor((f.loaded / f.size) * 100)) : 0);
    const status = f.state === "queued" ? "Waiting"
      : f.state === "saving" ? "Saving…"
        : f.state === "done" ? "Done"
          : f.state === "error" ? "Failed"
            : f.state === "cancelled" ? "Cancelled"
              : `${pct}%`;
    const meta = f.state === "error"
      ? esc(f.error || "Upload failed")
      : f.state === "cancelled"
        ? "Upload cancelled — this video was not saved."
        : `${esc(fmtBytes(Math.min(f.loaded, f.size)))} of ${esc(fmtBytes(f.size))}${f.stuck ? " · Weak network, still trying" : ""}`;
    // desk361: a video can be cancelled while it waits or uploads (not once it is being saved).
    const cancel = f.ctrl && (f.state === "queued" || f.state === "uploading")
      ? `<button type="button" class="crm-upload-cancel" data-upload-cancel="${esc(kind)}" data-upload-index="${i}" aria-label="Cancel uploading ${esc(f.name)}">Cancel</button>`
      : "";
    return `<li class="crm-upload-row is-${esc(f.state)}">
      <div class="crm-upload-progress-head"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${esc(status)}</span>${cancel}</div>
      <div class="crm-upload-bar" role="progressbar" aria-label="${esc(f.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <div class="crm-upload-progress-meta">${meta}</div>
    </li>`;
  }

  function uploadPanelHTML(kind) {
    const u = uploads[kind];
    if (!u) return kind === "recordings" && session() ? unfinishedHTML(session().email) : "";
    const [one, many] = UPLOAD_NOUN[kind];
    const total = u.files.length;
    const done = u.files.filter((f) => f.state === "done").length;
    const open = u.files.filter((f) => f.ctrl && (f.state === "queued" || f.state === "uploading")).length;
    const cancelAll = open > 1
      ? `<button type="button" class="crm-upload-cancel" data-upload-cancel="${esc(kind)}" data-upload-index="all">Cancel all</button>`
      : "";
    return `<div class="crm-upload-progress">
      <div class="crm-upload-progress-head"><b>Uploading ${total} ${total === 1 ? one : many}</b><span>${done} of ${total} done</span>${cancelAll}</div>
      <ul class="crm-upload-rows">${u.files.map((f, i) => uploadRowHTML(f, kind, i)).join("")}</ul>
      ${kind === "recordings" ? "" : `<p class="crm-upload-progress-note">Keep this page open until the upload finishes.</p>`}
    </div>`;
  }

  function paintUpload(kind) {
    const box = document.getElementById(UPLOAD_BOX[kind]);
    if (box) box.innerHTML = uploadPanelHTML(kind);
    if (kind === "recordings") paintUploadAwake();
  }

  /* desk361: Cancel (one video) / Cancel all on the upload rows. */
  let uploadCancelBound = false;
  function bindUploadCancel() {
    if (uploadCancelBound) return;
    uploadCancelBound = true;
    document.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest("[data-upload-cancel]") : null;
      if (!btn) return;
      e.preventDefault();
      const kind = btn.getAttribute("data-upload-cancel");
      const u = uploads[kind];
      if (!u) return;
      const which = btn.getAttribute("data-upload-index");
      const targets = which === "all" ? u.files : [u.files[Number(which)]].filter(Boolean);
      const open = targets.filter((f) => f.ctrl && (f.state === "queued" || f.state === "uploading"));
      if (!open.length) return;
      const msg = open.length === 1 ? `Cancel uploading “${open[0].name}”?` : `Cancel uploading ${open.length} videos?`;
      if (!confirm(msg)) return;
      for (const f of open) {
        if (!(f.state === "queued" || f.state === "uploading")) continue; // finished while the confirm was open
        if (f.state === "queued") f.state = "cancelled";
        f.ctrl.abort();
      }
      paintUpload(kind);
    });
  }

  function warnLeaveDuringUpload(e) {
    if (!anyUploadRunning()) return;
    e.preventDefault();
    e.returnValue = "";
  }

  /* desk399: while a phone uploads, the moving backdrop and blur stand still so it stays cooler. */
  function calmPhone(on) {
    document.documentElement.classList.toggle("crm-uploading", !!on && typeof MEDIA_ON_PHONE !== "undefined" && MEDIA_ON_PHONE);
  }

  /**
   * Upload `files` with `concurrency` workers. `work(file, entry, onProgress)` does the upload +
   * register for one file. Returns the entries (each ends "done" or "error").
   */
  async function runUploads(kind, files, work, concurrency, opts) {
    const cancellable = !!(opts && opts.cancellable) && typeof AbortController === "function";
    uploads[kind] = {
      files: files.map((f) => ({
        name: f.name || "file", size: Number(f.size) || 0, loaded: 0, state: "queued", error: "",
        ctrl: cancellable ? new AbortController() : null
      }))
    };
    bindUploadCancel();
    window.addEventListener("beforeunload", warnLeaveDuringUpload);
    calmPhone(true);
    paintUpload(kind);
    // Throttled repaint with a trailing paint, so the last progress update is never dropped.
    let lastPaint = 0;
    let trailing = null;
    const every = typeof MEDIA_ON_PHONE !== "undefined" && MEDIA_ON_PHONE ? 1000 : 150;
    const tick = (force) => {
      const now = Date.now();
      if (force || now - lastPaint > every) {
        lastPaint = now;
        if (trailing) { clearTimeout(trailing); trailing = null; }
        paintUpload(kind);
      } else if (!trailing) {
        trailing = setTimeout(() => { trailing = null; lastPaint = Date.now(); paintUpload(kind); }, every);
      }
    };
    const entries = uploads[kind].files;
    // Say so when a video has not moved for 15 seconds, instead of looking frozen.
    const stuckWatch = setInterval(() => {
      let changed = false;
      for (const f of entries) {
        const stuck = f.state === "uploading" && Date.now() - f.movedAt > 15000;
        if (stuck !== !!f.stuck) { f.stuck = stuck; changed = true; }
      }
      if (changed) tick(true);
    }, 3000);
    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const entry = entries[i];
        if (entry.state === "cancelled") continue; // cancelled while waiting
        entry.state = "uploading";
        entry.movedAt = Date.now();
        tick(true);
        try {
          await work(files[i], entry, (frac) => {
            if (entry.state === "cancelled") return;
            const loaded = Math.round(entry.size * Math.max(0, Math.min(1, frac)));
            if (loaded > entry.loaded) { entry.movedAt = Date.now(); entry.stuck = false; }
            entry.loaded = loaded;
            if (frac >= 1) entry.state = "saving";
            tick(frac >= 1);
          });
          entry.loaded = entry.size;
          entry.state = "done";
        } catch (err) {
          if (entry.ctrl && entry.ctrl.signal.aborted) {
            entry.state = "cancelled";
          } else {
            entry.state = "error";
            entry.error = String(err && err.message || "Upload failed");
            entry.code = String(err && err.code || "");
          }
        }
        tick(true);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, files.length)) }, worker));
    } finally {
      clearInterval(stuckWatch);
      if (trailing) clearTimeout(trailing);
      uploads[kind] = null;
      calmPhone(anyUploadRunning());
      paintUpload(kind);
      if (!anyUploadRunning()) window.removeEventListener("beforeunload", warnLeaveDuringUpload);
    }
    return entries;
  }

  function renderRecordings(root, s) {
    const cached = remoteStudioCached(s.email);
    const rows = studioRecordings(s.email);
    root.innerHTML = `<div class="crm-panel-view crm-studio">
      <section class="crm-section">
        <div class="crm-section-head">
          <div>
            <h3>Recording Submissions</h3>
            <p>Video formats only (mp4, webm, mov, and similar). Submit takes for the edit desk.</p>
          </div>
          <span class="crm-studio-count">${cached.loaded ? rows.length : "…"} file${rows.length === 1 ? "" : "s"}</span>
        </div>
        ${dropzoneHTML("recordings", VIDEO_ACCEPT, "Accepts mp4, webm, mov, and other video files")}
        <div id="crmStudioRecUpload" aria-live="polite">${uploadPanelHTML("recordings")}</div>
        <div id="crmUploadAwake"></div>
        <h4 class="crm-file-title">Uploaded videos</h4>
        <div class="crm-file-panel" id="crmStudioRecordingsList">${cached.loaded ? fileListHTML("recordings", rows) : `<div class="crm-file-empty">Loading recordings…</div>`}</div>
      </section>
    </div>`;
    paintUploadAwake();
    finishUploadedRecordings(s);
    resumeSavedVideos(s);
    if (!cached.loaded) {
      fetchRemoteStudio(s.email)
        .then(() => { if (session()?.email === s.email && currentView() === "recording-submissions") renderRecordings(root, s); })
        .catch(() => {
          const panel = $("#crmStudioRecordingsList");
          if (panel) panel.innerHTML = `<div class="crm-file-empty">Could not load recordings. Refresh and try again.</div>`;
        });
    }
  }

  function editingStatusBadge(status) {
    const label = String(status || "Under Review"); // desk346: unknown names show as-is, never as "Under Review"
    const slug = label.toLowerCase().replace(/\s+/g, "-");
    return `<span class="crm-eq-badge crm-eq-badge-${esc(slug)}">${esc(label)}</span>`;
  }

  /** Load workflow items the first time a view opens; repaint that view when they arrive. */
  function ensureWorkflowLoaded(root, s, view, painter) {
    if (workflowCached(s.email).loaded) return;
    fetchWorkflowFor(s.email)
      .then(() => { if (session()?.email === s.email && currentView() === view) painter(root, s); })
      .catch(() => {
        const cell = root.querySelector(".crm-sheet-empty");
        if (cell && currentView() === view) cell.textContent = "Could not load. Refresh and try again.";
      });
  }

  /* ---------- desk336: Editing Queue actions (Main Admin in Control, creator in their CRM) ---------- */
  function adminQueueMode() {
    return isOwnerDesk() && ownerHasFullEdit();
  }

  function withInline(url) {
    return url + (url.includes("?") ? "&" : "?") + "download=0";
  }

  function rawRecordingUrl(r, download) {
    if (!r.raw || r.raw.deleted || !r.raw.recordingId) return "";
    return `/api/creator/studio?action=download&kind=recordings&id=${encodeURIComponent(r.raw.recordingId)}&creatorEmail=${encodeURIComponent(r.creatorEmail || "")}${download ? "" : "&download=0"}`;
  }

  function eqPreviewHTML(url, label) {
    if (!url) return "";
    const same = isSameOriginMedia(url);
    if (!same) return `<a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">${esc(label)}</a>`;
    return `<details class="crm-eq-more crm-eq-preview">
      <summary class="crm-btn crm-btn-ghost crm-btn-sm">${esc(label)}</summary>
      <video src="${esc(withInline(url))}" controls preload="metadata" playsinline></video>
    </details>`;
  }

  /** desk392: Approve / Deny in Client Review. Deny asks for feedback, which goes to Control, not Lucky. */
  function eqDecisionHTML(r) {
    return `<button type="button" class="crm-btn crm-btn-primary crm-btn-sm crm-eq-approve" data-eq-action="creator_approve" data-eq-id="${esc(r.id)}">Approve</button>
      <details class="crm-eq-more">
        <summary class="crm-btn crm-btn-sm crm-eq-deny-btn">Deny</summary>
        <form class="crm-eq-form" data-eq-form="creator_deny" data-eq-id="${esc(r.id)}">
          <textarea name="note" rows="3" required maxlength="2000" placeholder="What should change in this video?"></textarea>
          <button type="submit" class="crm-btn crm-btn-primary crm-btn-sm">Send feedback</button>
        </form>
      </details>`;
  }

  /** The creator's answer for the cut on screen: "approved", "denied" or "". */
  function eqDecision(r) {
    const v = r.cut ? r.cut.n : 0;
    if (r.creatorApproval && r.creatorApproval.version === v) return "approved";
    if (r.creatorDenial && r.creatorDenial.version === v) return "denied";
    return "";
  }

  function eqNotesHTML(r) {
    const bits = [];
    if (r.raw) bits.push(r.raw.deleted ? "Raw video deleted" : `Raw: ${r.raw.name || "recording"}`);
    if (r.cut) bits.push(`Cut v${r.cut.n}`);
    let html = bits.length ? `<small class="crm-eq-sub">${esc(bits.join(" · "))}</small>` : "";
    if (r.feedback && r.feedback.note) {
      const who = r.feedback.from === "creator" ? "Creator" : "Admin";
      html += `<small class="crm-eq-note"><b>Changes required · from ${who}:</b> ${esc(r.feedback.note)}</small>`;
    }
    if (r.statusKey === "client_review" && eqDecision(r) === "denied" && r.creatorDenial.note) {
      html += `<small class="crm-eq-note"><b>${adminQueueMode() ? "Denied · feedback:" : "Your feedback:"}</b> ${esc(r.creatorDenial.note)}</small>`;
    }
    if (r.statusKey === "completed" && r.meta && r.meta.title) {
      html += `<small class="crm-eq-sub">Published as “${esc(r.meta.title)}”</small>`;
    }
    return html;
  }

  function eqAdminActionsHTML(r) {
    const cutUrl = r.cut ? r.cut.videoUrl : "";
    const out = [];
    const rawUrl = rawRecordingUrl(r, false);
    if (rawUrl) out.push(eqPreviewHTML(rawUrl, "Raw video"));
    if (cutUrl) out.push(eqPreviewHTML(cutUrl, r.statusKey === "editing" || r.statusKey === "post_review" ? "Preview final" : "Final video"));
    if (r.statusKey === "editing" || r.statusKey === "post_review") {
      if (r.cut) out.push(`<button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-eq-action="send_to_client" data-eq-id="${esc(r.id)}">Send to Client Review</button>`);
    } else if (r.statusKey === "client_review") {
      // desk395: the title and description are filled in on Control → Approval & Review, not here.
      if (r.creatorApproval) out.push(`<span class="crm-eq-decision crm-eq-decision-ok">Approved</span>`);
      else if (eqDecision(r) === "denied") out.push(`<span class="crm-eq-decision crm-eq-decision-no">Denied</span>`);
      else out.push(eqDecisionHTML(r)); // desk392: Control can answer for the creator
    } else if (r.statusKey === "under_review") {
      // desk342: Under Review = the admin checks the raw video; Lucky sees it only after "Move to Editing".
      out.push(`<button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-eq-action="set_status" data-eq-status="editing" data-eq-id="${esc(r.id)}">Move to Editing</button>`);
    }
    return out.join("") || "—";
  }

  function eqCreatorActionsHTML(r) {
    const cutUrl = r.cut ? r.cut.videoUrl : "";
    if (r.statusKey === "client_review") {
      // desk345: two choices — Approve / Deny. The decision shows in Control's Approval & Review.
      const decision = eqDecision(r);
      if (decision === "approved") {
        return `${eqPreviewHTML(cutUrl, "Watch")}<span class="crm-eq-decision crm-eq-decision-ok">Approved</span>`;
      }
      if (decision === "denied") {
        return `${eqPreviewHTML(cutUrl, "Watch")}<span class="crm-eq-decision crm-eq-decision-no">Denied</span>`;
      }
      return `${eqPreviewHTML(cutUrl, "Watch")} ${eqDecisionHTML(r)}`;
    }
    if (r.statusKey === "completed") return eqPreviewHTML(cutUrl, "Watch");
    return "—";
  }

  async function eqSend(id, action, note, meta, status) {
    const res = await fetch("/api/editor/workflow", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id, action, note: note || "", meta: meta || undefined, status: status || undefined })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Could not update the video");
    return data;
  }

  async function eqRun(el, id, action, note, meta, status) {
    if (!id) return;
    // desk341: actions on Control's Approval & Review page refresh that page, not a creator desk.
    const inApproval = !!(el && el.closest && el.closest("#adminApprovalHost"));
    const s = inApproval ? null : session();
    if (!inApproval && !s) return;
    const buttons = el ? Array.from(el.querySelectorAll ? el.querySelectorAll("button") : []) : [];
    if (el && el.tagName === "BUTTON") buttons.push(el);
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await eqSend(id, action, note, meta, status);
      if (inApproval) {
        await refreshAdminApproval();
        return;
      }
      await fetchWorkflowFor(s.email).catch(() => {});
      if (session()?.email === s.email) renderView(currentView());
    } catch (err) {
      buttons.forEach((b) => { b.disabled = false; });
      alert(err.message || "Could not update the video");
    }
  }

  /* ---------- desk342: Control → Approval & Review — one table, status menu, View / Download / Delete ---------- */
  // Flow: creator uploads → Under Review (admin checks the raw video) → admin moves it to Editing
  // (Lucky now sees it) → Lucky uploads the edit → Client Review (creator) → Completed.
  let adminApproval = null; // { host, items, creators, loaded, error, filter, open: {id, kind}, busy, timer }
  const APPROVAL_ORDER = { under_review: 0, post_review: 1, editing: 2, client_review: 3, completed: 4 };
  const APPROVAL_STATUSES = ["under_review", "editing", "post_review", "client_review", "completed"];
  const APPROVAL_POLL_MS = 6000;
  let approvalLastGood = null; // desk360: last list we showed — repaints instantly when the page opens again

  async function loadAdminApproval() {
    // desk360: never wait forever — after 20s show an error with Retry instead of "Loading videos…".
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : 0;
    let res;
    try {
      res = await fetch("/api/editor/workflow", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined
      });
    } catch (err) {
      throw new Error(err && err.name === "AbortError" ? "The videos are taking too long to load." : "Could not reach the server.");
    } finally {
      if (timer) clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Could not load the videos");
    return {
      items: Array.isArray(data.items) ? data.items : [],
      autoReview: Array.isArray(data.autoReview) ? data.autoReview : [],
      creators: Array.isArray(data.creators) ? data.creators : []
    };
  }

  /* desk347: every video is two separate rows in Approval & Review —
   *   the creator's upload (Recording Submissions)  → Under Review / Editing
   *   Lucky's edit (Final Video Uploads)            → Post Review / Client Review
   * Both rows read the same queue item: the raw row is "Editing" once the admin approved it,
   * the edit row exists once Lucky's edit is in Post Review or later. */
  const RAW_MENU = ["under_review", "editing"];
  const EDIT_MENU = ["post_review", "client_review", "completed"]; // desk353: + Completed (title / description form)
  const EDIT_STAGES = ["post_review", "client_review", "completed"];
  // desk384: an Auto Edit video comes here as soon as it is ready; approving it (with a name) puts it
  // in the creator's Content Library.
  const AUTO_MENU = ["post_review", "completed"];

  function approvalCreatorName(st, x) {
    const c = st.creators.find((y) => studioEmailKey(y.email) === studioEmailKey(x.creatorEmail));
    return (c && c.name) || x.creatorName || x.creatorEmail || "Creator";
  }

  function approvalRows(st) {
    const rows = [];
    const queued = new Set(st.items.flatMap((x) => (x.versions || []).map((v) => v.videoUrl)));
    for (const a of st.autoReview) {
      if (!a.approvedAt && queued.has(a.videoUrl)) continue; // Lucky also sent it: that row decides
      rows.push({
        key: `auto:${a.id}`, kind: "auto", auto: a, status: a.approvedAt ? "completed" : "post_review", title: a.title,
        x: { creatorEmail: a.creatorEmail, creatorName: a.creatorName, updatedAt: a.approvedAt || a.readyAt },
        cut: { videoUrl: a.videoUrl, name: `${a.title}.mp4` }
      });
    }
    for (const x of st.items) {
      const cut = latestCut(x);
      if (x.raw && !x.raw.deleted) {
        rows.push({ key: `${x.id}:raw`, kind: "raw", x, status: x.status === "under_review" ? "under_review" : "editing", title: x.title });
      }
      if (cut && EDIT_STAGES.includes(x.status)) {
        const fileTitle = String(cut.name || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim();
        rows.push({ key: `${x.id}:edit`, kind: "edit", x, status: x.status, title: fileTitle || x.title, cut });
      }
    }
    return rows;
  }

  function approvalNeedsAdmin(row) {
    return row.status === "under_review" || row.status === "post_review";
  }

  /** Under the edit row's status: what the creator decided in Client Review (desk345). */
  function approvalClientDecisionHTML(row) {
    const x = row.x;
    if (row.kind !== "edit" || (x.status !== "client_review" && x.status !== "completed")) return "";
    const v = row.cut ? row.cut.n : 0;
    if (x.creatorApproval && x.creatorApproval.version === v) {
      return `<span class="ad-ap-decision ad-ap-decision-ok">Approved</span>`;
    }
    if (x.creatorDenial && x.creatorDenial.version === v) {
      return `<span class="ad-ap-decision ad-ap-decision-no">Denied</span>${x.creatorDenial.note ? `<small class="ad-ap-decision-note">${esc(x.creatorDenial.note)}</small>` : ""}`; // desk392: with the feedback
    }
    if (x.status === "completed") return ""; // desk398: completed without Client Review
    return `<span class="ad-ap-decision ad-ap-decision-wait">Waiting</span>`;
  }

  function approvalStatusSelectHTML(row) {
    const menu = row.kind === "raw" ? RAW_MENU : row.kind === "auto" ? AUTO_MENU : EDIT_MENU;
    const opts = menu.map((k) => `<option value="${k}"${k === row.status ? " selected" : ""}>${esc(WORKFLOW_STATUS_LABEL[k] || k)}</option>`).join("");
    return `<select class="ad-ap-status ad-ap-status-${esc(row.status)}" data-ap-status aria-label="Status of ${esc(row.title)}">${opts}</select>`;
  }

  function approvalNotesHTML(row) {
    const x = row.x;
    if (row.kind === "auto") return `<small class="crm-eq-sub">${esc(row.auto.file)} · Auto Edit · ${esc(row.auto.label)} · Round ${esc(row.auto.round)}</small>${row.auto.caption ? "" : `<small class="crm-eq-sub">No caption yet</small>`}`;
    if (row.kind === "raw" && x.status === "editing" && x.feedback && x.feedback.note) {
      return `<small class="crm-eq-note"><b>Changes · from ${x.feedback.from === "creator" ? "Creator" : "Admin"}:</b> ${esc(x.feedback.note)}</small>`;
    }
    return "";
  }

  function approvalMediaUrl(row, download) {
    if (row.kind === "raw") return rawRecordingUrl(row.x, download);
    const url = row.cut ? row.cut.videoUrl : "";
    if (!url) return "";
    return download || !isSameOriginMedia(url) ? url : withInline(url);
  }

  function approvalDownloadHTML(row) {
    const url = approvalMediaUrl(row, true);
    if (!url) return `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" disabled>Download</button>`;
    const name = row.kind === "raw" ? ((row.x.raw && row.x.raw.name) || row.title) : ((row.cut && row.cut.name) || row.title + ".mp4");
    return isSameOriginMedia(url)
      ? `<a class="crm-btn crm-btn-ghost crm-btn-sm" style="text-decoration:none" href="${esc(url)}" download="${esc(name)}" rel="noopener">Download</a>`
      : `<a class="crm-btn crm-btn-ghost crm-btn-sm" style="text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Download</a>`;
  }

  function approvalViewHTML(row) {
    const url = approvalMediaUrl(row, false);
    const label = row.kind === "raw" ? "Creator's video" : row.kind === "auto" ? `Auto Edit · Round ${row.auto.round}` : `Lucky's edit · v${row.cut ? row.cut.n : 1}`;
    const body = !url ? `<p class="muted">No video file to show.</p>`
      : (row.kind === "raw" || isSameOriginMedia(row.cut.videoUrl))
        ? `<figure><figcaption>${esc(label)}</figcaption><video src="${esc(url)}" controls preload="metadata" playsinline></video></figure>`
        : `<figure><figcaption>${esc(label)}</figcaption><a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open link</a></figure>`;
    return `<div class="ad-ap-panel ad-ap-view">${body}<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-close>Close</button></div>`;
  }

  /** desk353: Completed → title + description; the edit then goes to the creator's Content Library. */
  function approvalCompleteFormHTML(row) {
    // desk385: a video Lucky sent from Auto Edit starts with the name and caption of its script.
    const a = adminApproval.autoReview.find((v) => row.cut && v.videoUrl === row.cut.videoUrl);
    const m = row.x.meta || (a && a.captions.length ? { title: a.title, description: a.caption } : {});
    return `<form class="ad-ap-panel crm-eq-form" data-ap-form="completed" data-key="${esc(row.key)}">
      <p class="ad-ap-panel-title">Mark Completed — the video, title and description go to the creator's Content Library</p>
      <label>Video title<input name="title" required maxlength="200" value="${esc(m.title || row.title || "")}"></label>
      <label>Video description<textarea name="description" rows="4" required maxlength="5000">${esc(m.description || "")}</textarea></label>
      <div class="ad-ap-panel-actions"><button type="submit" class="crm-btn crm-btn-primary crm-btn-sm">Mark Completed</button>
      <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-close>Cancel</button></div>
    </form>`;
  }

  /** desk384/385: approving an Auto Edit video: its name and caption, filled in from its script. */
  function approvalNameFormHTML(row) {
    return `<form class="ad-ap-panel crm-eq-form" data-ap-form="approve" data-key="${esc(row.key)}">
      <p class="ad-ap-panel-title">Approve — the video goes to ${esc(approvalCreatorName(adminApproval, row.x))}'s Content Library with this name and caption</p>
      <label>Video name<input name="name" required maxlength="200" value="${esc(row.title)}"></label>
      <label>Caption<textarea name="caption" rows="5" maxlength="5000" placeholder="No script matched this video. Write the caption here.">${esc(row.auto.caption)}</textarea></label>
      ${row.auto.captions.length > 1 ? `<div class="ad-ap-panel-actions">${row.auto.captions.map((c, i) => `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-caption="${i}">Use caption ${i + 1}</button>`).join("")}</div>` : ""}
      <div class="ad-ap-panel-actions"><button type="submit" class="crm-btn crm-btn-primary crm-btn-sm">Approve</button>
      <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-close>Cancel</button></div>
    </form>`;
  }

  function openApprovalNameForm(row) {
    adminApproval.open = { key: row.key, kind: "approve" };
    paintAdminApproval();
    adminApproval.host.querySelector('[data-ap-form="approve"] input[name="name"]')?.select();
  }

  async function approvalAutoSend(row, action, name, caption) {
    const st = adminApproval;
    if (!st || st.busy) return;
    st.busy = true;
    try {
      const res = await fetch("/api/editor/auto-edit", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ id: row.auto.jobId, video: row.auto.id, action, name, caption })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not update the video");
      st.open = null;
      await refreshAdminApproval();
    } catch (err) {
      alert(err.message || "Could not update the video");
    } finally {
      st.busy = false;
      paintAdminApproval();
    }
  }

  function paintAdminApproval() {
    const st = adminApproval;
    if (!st || !st.host || !st.host.isConnected) return;
    if (!st.loaded) {
      st.host.innerHTML = st.error
        ? `<div class="ad-card"><p class="muted">${esc(st.error)}</p><button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-retry>Retry</button></div>`
        : `<div class="ad-card"><p class="muted">Loading videos…</p></div>`;
      return;
    }
    const all = approvalRows(st);
    const counts = { all: all.length };
    for (const k of APPROVAL_STATUSES) counts[k] = all.filter((r) => r.status === k).length;
    const list = all
      .filter((r) => st.filter === "all" || r.status === st.filter)
      .sort((a, b) => (APPROVAL_ORDER[a.status] ?? 9) - (APPROVAL_ORDER[b.status] ?? 9)
        || String(b.x.updatedAt || b.x.createdAt || "").localeCompare(String(a.x.updatedAt || a.x.createdAt || "")));
    const chip = (k, label) => `<button type="button" class="ad-ap-chip${st.filter === k ? " on" : ""}${k !== "all" ? " ad-ap-chip-" + k : ""}" data-ap-filter="${k}">${esc(label)} <b>${counts[k] || 0}</b></button>`;
    const rows = list.map((row) => {
      const name = approvalCreatorName(st, row.x);
      const open = st.open && st.open.key === row.key ? st.open.kind || "view" : "";
      return `<tr data-key="${esc(row.key)}"${open ? ' class="is-open"' : ""}>
          <td class="ad-ap-creator"><span class="ad-ap-avatar" aria-hidden="true">${esc(String(name).trim().charAt(0).toUpperCase() || "?")}</span><b>${esc(name)}</b></td>
          <td class="crm-eq-title"><b>${esc(row.title)}</b>${approvalNotesHTML(row)}</td>
          <td class="ad-ap-status-cell">${approvalStatusSelectHTML(row)}</td>
          <td class="ad-ap-actions${row.kind === "auto" && !row.auto.approvedAt ? " ad-ap-actions-4" : ""}">
            ${row.kind === "auto" && !row.auto.approvedAt ? `<button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-ap-approve>Approve</button>` : ""}
            <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm${open === "view" ? " on" : ""}" data-ap-view>View</button>
            ${approvalDownloadHTML(row)}
            <button type="button" class="crm-btn crm-btn-sm ad-ap-delete" data-ap-delete>Delete</button>
          </td>
          <td class="ad-ap-client">${approvalClientDecisionHTML(row) || `<span class="ad-ap-client-none">—</span>`}</td>
        </tr>${open ? `<tr class="ad-ap-panel-row"><td colspan="5">${open === "complete" ? approvalCompleteFormHTML(row) : open === "approve" ? approvalNameFormHTML(row) : approvalViewHTML(row)}</td></tr>` : ""}`;
    }).join("");
    st.host.innerHTML = `<div class="ad-approval">
      <div class="ad-ap-chips" role="toolbar" aria-label="Filter by status">
        ${chip("all", "All")}${APPROVAL_STATUSES.filter((k) => k !== "completed" || counts[k]).map((k) => chip(k, WORKFLOW_STATUS_LABEL[k])).join("")}
      </div>
      <section class="crm-section ad-approval-group">
        <div class="crm-sheet-scroll crm-studio-sheet">
          <table class="crm-sheet-table ad-ap-table">
            <thead><tr><th>Creator Name</th><th>Video Title</th><th>Status</th><th>Actions</th><th>Client</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="5" class="crm-sheet-empty">${all.length ? "No videos with this status." : "No videos yet. They appear here when creators upload recordings."}</td></tr>`}</tbody>
          </table>
        </div>
      </section>
    </div>`;
  }

  function approvalRowByKey(key) {
    if (!adminApproval) return null;
    return approvalRows(adminApproval).find((r) => r.key === key) || null;
  }

  async function approvalRequest(method, body) {
    const res = await fetch("/api/editor/workflow", {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Could not update the video");
    if (adminApproval && Array.isArray(data.items)) adminApproval.items = data.items; // owner gets every item back
    return data;
  }

  async function approvalSend(method, body, failMsg) {
    const st = adminApproval;
    if (!st || st.busy) return;
    st.busy = true;
    try {
      await approvalRequest(method, body);
      st.open = null;
    } catch (err) {
      alert(err.message || failMsg);
    } finally {
      st.busy = false;
      paintAdminApproval();
    }
  }

  /** Someone is reading, typing or picking — a background refresh must not repaint under them. */
  function approvalBusy() {
    const st = adminApproval;
    if (!st || st.busy || st.open) return true;
    const a = document.activeElement;
    if (a && st.host.contains(a) && a.matches("select, input, textarea")) return true;
    return !!st.host.querySelector("details[open]");
  }

  function bindAdminApproval(host) {
    if (host.__apBound) return;
    host.__apBound = true;
    host.addEventListener("click", (e) => {
      const st = adminApproval;
      const t = e.target instanceof Element ? e.target : null;
      if (!st || !t) return;
      if (t.closest("[data-ap-retry]")) {
        st.error = "";
        if (!st.loaded) paintAdminApproval();
        refreshAdminApproval({ paint: true });
        return;
      }
      const filter = t.closest("[data-ap-filter]");
      if (filter) {
        st.filter = filter.getAttribute("data-ap-filter") || "all";
        st.open = null;
        paintAdminApproval();
        return;
      }
      if (t.closest("[data-ap-close]")) {
        st.open = null;
        paintAdminApproval();
        return;
      }
      const pick = t.closest("[data-ap-caption]");
      if (pick) {
        const form = pick.closest("form");
        const from = approvalRowByKey(form.getAttribute("data-key"));
        if (from) form.elements.caption.value = from.auto.captions[Number(pick.getAttribute("data-ap-caption"))] || "";
        return;
      }
      const tr = t.closest("tr[data-key]");
      const row = tr ? approvalRowByKey(tr.getAttribute("data-key")) : null;
      if (!row) return;
      if (t.closest("[data-ap-view]")) {
        st.open = st.open && st.open.key === row.key && st.open.kind === "view" ? null : { key: row.key, kind: "view" };
        paintAdminApproval();
        return;
      }
      if (t.closest("[data-ap-approve]")) {
        openApprovalNameForm(row);
        return;
      }
      if (t.closest("[data-ap-delete]") && row.kind === "auto") {
        if (!confirm(`Remove “${row.title}” from Approval & Review${row.auto.approvedAt ? " and the creator's Content Library" : ""}?\n\nThe video file stays on Lucky's Auto Edit page.`)) return;
        approvalAutoSend(row, "remove");
        return;
      }
      if (t.closest("[data-ap-delete]")) {
        if (row.kind === "raw") {
          if (!confirm(`Delete “${row.title}” everywhere?\n\nIt is removed from Approval & Review, Lucky's CRM and the creator's CRM${latestCut(row.x) ? ", with Lucky's edits" : ""} — including the creator's raw recording in Recording Submissions.\n\nThis can't be undone.`)) return;
          approvalSend("DELETE", { id: row.x.id }, "Could not delete the video");
        } else {
          if (!confirm(`Delete Lucky's edit “${row.title}”?\n\nThe creator's video goes back to Editing so Lucky can upload a new edit. This can't be undone.`)) return;
          approvalSend("DELETE", { id: row.x.id, version: "latest" }, "Could not delete the edit");
        }
      }
    });
    host.addEventListener("change", (e) => {
      const sel = e.target instanceof Element ? e.target.closest("[data-ap-status]") : null;
      const tr = sel ? sel.closest("tr[data-key]") : null;
      const row = tr ? approvalRowByKey(tr.getAttribute("data-key")) : null;
      if (!sel || !row) return;
      const to = sel.value;
      sel.value = row.status; // stays as-is until the change is saved
      if (to === row.status) return;
      if (row.kind === "auto") {
        if (to === "completed") openApprovalNameForm(row);
        else if (confirm(`Move “${row.title}” back to Post Review? The creator stops seeing it.`)) approvalAutoSend(row, "unapprove");
        return;
      }
      const x = row.x;
      if (row.kind === "raw") {
        if (to === "editing" && x.status !== "under_review") return; // already past Under Review
        if (to === "under_review" && !confirm(`Move “${row.title}” back to Under Review? Lucky won't see it until you move it to Editing again.${latestCut(x) && x.status !== "editing" ? "\n\nLucky's edit row is hidden until then." : ""}`)) return;
      } else {
        if (to === "completed") {
          // desk398: Client Review can be skipped; only a video the creator denied asks first.
          if (eqDecision({ cut: latestCut(x), creatorApproval: x.creatorApproval, creatorDenial: x.creatorDenial }) === "denied"
            && !confirm(`The creator denied “${row.title}”. Mark it Completed anyway?`)) return;
          adminApproval.open = { key: row.key, kind: "complete" };
          paintAdminApproval();
          adminApproval.host.querySelector('[data-ap-form="completed"] textarea[name="description"]')?.focus();
          return;
        }
        if (to === "client_review" && !confirm(`Send Lucky's edit “${row.title}” to the creator for review?`)) return;
        if (to === "post_review" && !confirm(`Move Lucky's edit “${row.title}” back to Post Review? The creator stops seeing it.`)) return;
      }
      approvalSend("PATCH", { id: x.id, action: "set_status", status: to }, "Could not change the status");
    });
    host.addEventListener("submit", (e) => {
      const form = e.target instanceof Element ? e.target.closest("form[data-ap-form]") : null;
      if (!form) return;
      e.preventDefault();
      const row = approvalRowByKey(form.getAttribute("data-key"));
      if (!row) return;
      const fd = new FormData(form);
      if (form.getAttribute("data-ap-form") === "approve") {
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        form.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        approvalAutoSend(row, "approve", name, String(fd.get("caption") || "").trim());
        return;
      }
      const title = String(fd.get("title") || "").trim();
      const description = String(fd.get("description") || "").trim();
      if (!title || !description) return;
      form.querySelectorAll("button").forEach((b) => { b.disabled = true; });
      approvalSend("PATCH", { id: row.x.id, action: "set_status", status: "completed", meta: { title, description } }, "Could not mark the video Completed");
    });
  }

  async function refreshAdminApproval(opts) {
    const st = adminApproval;
    if (!st) return;
    let changed = false;
    try {
      const data = await loadAdminApproval();
      if (adminApproval !== st) return;
      const mark = () => JSON.stringify([st.items.map((x) => [x.id, x.status, x.updatedAt]), st.autoReview.map((a) => [a.id, a.approvedAt, a.title, a.caption])]);
      const before = mark();
      st.items = data.items;
      st.autoReview = data.autoReview;
      st.creators = data.creators;
      changed = !st.loaded || before !== mark();
      st.loaded = true;
      st.error = "";
      approvalLastGood = { items: st.items, autoReview: st.autoReview, creators: st.creators };
    } catch (err) {
      if (!st.loaded) {
        st.error = err.message || "Could not load the videos";
        paintAdminApproval();
      }
      return;
    }
    if (changed || (opts && opts.paint)) {
      if (!(opts && opts.background) || !approvalBusy()) {
        // desk360: a painting error used to be swallowed, leaving "Loading videos…" forever.
        try { paintAdminApproval(); } catch (err) {
          console.error("[approval] paint failed", err);
          if (st.host) st.host.innerHTML = `<div class="ad-card"><p class="muted">Could not show the videos (${esc(err.message || "error")}).</p><button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ap-retry>Retry</button></div>`;
        }
      }
    }
  }

  /** Mount the page into `host` (Control). Re-mounting the same host keeps the data and repaints. */
  function mountAdminApproval(host) {
    if (!adminApproval || adminApproval.host !== host) {
      if (adminApproval && adminApproval.timer) clearInterval(adminApproval.timer);
      adminApproval = { host, items: approvalLastGood ? approvalLastGood.items : [], autoReview: approvalLastGood ? approvalLastGood.autoReview : [], creators: approvalLastGood ? approvalLastGood.creators : [], loaded: !!approvalLastGood, error: "", filter: "all", open: null, busy: false, timer: 0 };
    }
    const st = adminApproval;
    bindAdminApproval(host);
    paintAdminApproval();
    // Live: new uploads and creator / Lucky changes show without a page refresh.
    if (!st.timer) {
      st.timer = setInterval(() => {
        if (!st.host.isConnected) {
          clearInterval(st.timer);
          st.timer = 0;
          return;
        }
        if (document.visibilityState === "visible") refreshAdminApproval({ background: true });
      }, APPROVAL_POLL_MS);
    }
    return refreshAdminApproval({ paint: true });
  }

  let eqHandlersBound = false;
  function bindEditingQueueHandlers() {
    if (eqHandlersBound) return;
    eqHandlersBound = true;
    document.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest("[data-eq-action]") : null;
      if (!btn) return;
      e.preventDefault();
      const action = btn.getAttribute("data-eq-action");
      const id = btn.getAttribute("data-eq-id");
      if (action === "send_to_client" && !confirm("Send this edited video to the creator for approval?")) return;
      if (action === "creator_approve" && !confirm(adminQueueMode() ? "Approve this video for the creator?" : "Approve this video? Bizgarh will then publish it to your Content Library.")) return;
      eqRun(btn, id, action, "", undefined, btn.getAttribute("data-eq-status") || "");
    });
    document.addEventListener("submit", (e) => {
      const form = e.target && e.target.closest ? e.target.closest("form[data-eq-form]") : null;
      if (!form) return;
      e.preventDefault();
      const action = form.getAttribute("data-eq-form");
      const id = form.getAttribute("data-eq-id");
      const fd = new FormData(form);
      eqRun(form, id, action, String(fd.get("note") || "").trim());
    });
  }

  function renderEditingQueue(root, s) {
    bindEditingQueueHandlers();
    const loaded = workflowCached(s.email).loaded;
    const rows = studioQueue(s.email);
    const admin = adminQueueMode();
    const body = !loaded
      ? `<tr><td colspan="3" class="crm-sheet-empty">Loading editing queue…</td></tr>`
      : rows.length
        ? rows.map((r) => `<tr data-eq-id="${esc(r.id)}">
          <td class="crm-eq-title">${esc(r.title)}${eqNotesHTML(r)}</td>
          <td>${editingStatusBadge(r.status)}</td>
          <td class="crm-eq-actions">${admin ? eqAdminActionsHTML(r) : eqCreatorActionsHTML(r)}</td>
        </tr>`).join("")
        : `<tr><td colspan="3" class="crm-sheet-empty">No videos in the editing queue</td></tr>`;
    ensureWorkflowLoaded(root, s, currentView() === "review-approval" ? "review-approval" : "editing-queue", renderEditingQueue);
    root.innerHTML = `<div class="crm-panel-view crm-studio">
      <section class="crm-section">
        <div class="crm-section-head">
          <div>
            <h3>Editing Queue</h3>
            <p>${admin
              ? "Send each edited video to the creator. After it is approved, complete it in Approval & Review."
              : "Under Review → Editing → Client Review → Completed. Approve or request changes when a video reaches Client Review."}</p>
          </div>
          <span class="crm-studio-count">${loaded ? rows.length : "…"} video${rows.length === 1 ? "" : "s"}</span>
        </div>
        <div class="crm-sheet-scroll crm-studio-sheet">
          <table class="crm-sheet-table crm-eq-table">
            <thead><tr><th>Video Title</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </section>
    </div>`;
  }

  function libraryThumbHTML(row) {
    // Same-origin media can show a first-frame preview; external links (Drive etc.) get the icon.
    if (row.videoUrl && isSameOriginMedia(row.videoUrl)) {
      const src = row.videoUrl + (row.videoUrl.includes("?") ? "&" : "?") + "download=0#t=0.5";
      return `<div class="crm-lib-thumb"><video src="${esc(src)}" muted preload="metadata" playsinline></video></div>`;
    }
    return `<div class="crm-lib-thumb crm-lib-thumb-ph" aria-hidden="true">${icon("clapper")}</div>`;
  }

  /* desk357: Content Library → View opens a large popup: the video, the title and the full
   * description (any length, line breaks kept) with Copy buttons — easy to read and to post. */
  const libRowsById = new Map();

  function closeLibraryViewer() {
    const el = document.getElementById("crmLibViewer");
    if (el) el.remove();
    document.removeEventListener("keydown", onLibraryViewerKey);
  }

  function onLibraryViewerKey(e) {
    if (e.key === "Escape") closeLibraryViewer();
  }

  function openLibraryViewer(id) {
    const r = libRowsById.get(id);
    if (!r) return;
    closeLibraryViewer();
    const url = r.videoUrl || "";
    const same = isSameOriginMedia(url);
    const playUrl = same ? url + (url.includes("?") ? "&" : "?") + "download=0" : url;
    const video = !url ? `<div class="crm-lib-viewer-novideo">No video file</div>`
      : same ? `<video src="${esc(playUrl)}" controls preload="metadata" playsinline></video>`
        : `<a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open video link</a>`;
    const dl = url && same
      ? `<a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(url)}" download="${esc((r.title || "video") + ".mp4")}" rel="noopener" style="text-decoration:none">Download video</a>`
      : "";
    const tags = r.hashtags.length ? `<p class="crm-lib-viewer-tags">${esc(r.hashtags.join(" "))}</p>` : "";
    const overlay = document.createElement("div");
    overlay.id = "crmLibViewer";
    overlay.className = "crm-course-overlay crm-script-viewer-overlay";
    overlay.innerHTML = `
      <div class="crm-course-popup crm-lib-viewer" role="dialog" aria-modal="true" aria-label="${esc(r.title)}">
        <header class="crm-lib-viewer-head">
          <h2>${esc(r.title)}</h2>
          <div class="crm-file-actions">${dl}<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-lib-close>Close</button></div>
        </header>
        <div class="crm-lib-viewer-body">
          <div class="crm-lib-viewer-video">${video}</div>
          <div class="crm-lib-viewer-text">
            <section>
              <div class="crm-lib-viewer-label"><span>Title</span><button type="button" class="crm-lib-copy" data-lib-copy="title">Copy</button></div>
              <p class="crm-lib-viewer-title">${esc(r.title)}</p>
            </section>
            <section class="crm-lib-viewer-desc-wrap">
              <div class="crm-lib-viewer-label"><span>Description</span><button type="button" class="crm-lib-copy" data-lib-copy="caption">Copy</button></div>
              <div class="crm-lib-viewer-desc">${esc(r.caption || "No description.")}</div>
              ${tags}
            </section>
          </div>
        </div>
      </div>`;
    overlay.addEventListener("click", (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (e.target === overlay || (t && t.closest("[data-lib-close]"))) { closeLibraryViewer(); return; }
      const copy = t && t.closest("[data-lib-copy]");
      if (copy) {
        const text = copy.getAttribute("data-lib-copy") === "title" ? r.title : [r.caption, r.hashtags.join(" ")].filter(Boolean).join("\n\n");
        const done = () => { copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy"; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => {});
      }
    });
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onLibraryViewerKey);
  }

  document.addEventListener("click", (e) => {
    const btn = e.target instanceof Element ? e.target.closest("[data-lib-view]") : null;
    if (!btn) return;
    e.preventDefault();
    openLibraryViewer(btn.getAttribute("data-lib-view"));
  });

  function renderContentLibrary(root, s) {
    const loaded = workflowCached(s.email).loaded;
    const rows = studioLibrary(s.email);
    libRowsById.clear();
    rows.forEach((r) => libRowsById.set(r.id, r));
    const body = !loaded
      ? `<tr><td colspan="5" class="crm-sheet-empty">Loading content library…</td></tr>`
      : rows.length
        ? rows.map((r) => {
          const url = r.videoUrl || "";
          const sameOrigin = isSameOriginMedia(url);
          const watch = url
            ? `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-lib-view="${esc(r.id)}">View</button>`
            : "";
          const dl = url && sameOrigin
            ? `<a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(url)}" download="${esc((r.title || "video") + ".mp4")}" rel="noopener" style="text-decoration:none">Download</a>`
            : "";
          const tags = r.hashtags.length ? `<small class="crm-lib-tags">${esc(r.hashtags.join(" "))}</small>` : "";
          return `<tr data-lib-id="${esc(r.id)}">
          <td class="crm-lib-preview-cell">${libraryThumbHTML(r)}</td>
          <td class="crm-lib-title">${esc(r.title)}${r.tag ? `<small class="crm-lib-tags">${r.old ? "Old version · " : ""}${esc(r.tag)}</small>` : ""}</td>
          <td class="crm-lib-caption" title="${esc(r.caption || "")}"><span class="crm-lib-caption-text">${esc(r.caption || "—")}</span>${tags}</td>
          <td>—</td>
          <td class="crm-lib-actions">${watch}${dl}${!watch && !dl ? "—" : ""}</td>
        </tr>`;
        }).join("")
        : `<tr><td colspan="5" class="crm-sheet-empty">Content library is empty</td></tr>`;
    ensureWorkflowLoaded(root, s, "content-library", renderContentLibrary);
    root.innerHTML = `<div class="crm-panel-view crm-studio">
      <section class="crm-section">
        <div class="crm-section-head">
          <div>
            <h3>Content Library</h3>
            <p>Completed videos with their final file, title, description, and hashtags, plus approved Auto Edit videos.</p>
          </div>
          <span class="crm-studio-count">${loaded ? rows.length : "…"} item${rows.length === 1 ? "" : "s"}</span>
        </div>
        <div class="crm-sheet-scroll crm-studio-sheet">
          <table class="crm-sheet-table crm-lib-table">
            <thead>
              <tr>
                <th>Video Preview</th>
                <th>Video title</th>
                <th>Caption</th>
                <th>PDF</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </section>
    </div>`;
  }

  function paintScriptPending(errMsg) {
    const wrap = $(".crm-studio-script-pending-wrap");
    if (wrap) wrap.innerHTML = scriptPendingHTML();
    if (errMsg) {
      const status = $("#crmStudioScriptStatus");
      if (status) status.textContent = errMsg;
    }
  }

  async function stageScriptFiles(fileList) {
    if (!canOwnerPostScripts()) return;
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const maxBytes = await scriptUploadMaxBytes();
    const accepted = files.filter(isScriptFile);
    const tooBig = accepted.filter((f) => (Number(f.size) || 0) > maxBytes);
    const ok = accepted.filter((f) => (Number(f.size) || 0) <= maxBytes);
    const rejectedType = files.length - accepted.length;
    if (!ok.length) {
      pendingScriptFiles = [];
      paintScriptPending(
        tooBig.length
          ? `File too large — max ${Math.round(maxBytes / (1024 * 1024))} MB.`
          : "Scripts accept PDF or Word (.pdf, .doc, .docx) only."
      );
      return;
    }
    pendingScriptFiles = ok;
    let tip = "";
    if (rejectedType) tip = `${rejectedType} file(s) skipped — PDF/Word only.`;
    if (tooBig.length) {
      tip = (tip ? tip + " " : "") + `${tooBig.length} file(s) skipped — over ${Math.round(maxBytes / (1024 * 1024))} MB.`;
    }
    paintScriptPending(tip);
    return tip;
  }

  async function postPendingScripts(staff) {
    if (!canOwnerPostScripts() || !staff) return;
    const ok = pendingScriptFiles.slice();
    if (!ok.length) {
      paintScriptPending("Choose a PDF or Word file first.");
      return;
    }
    if (uploads.scripts) return;
    const maxBytes = await scriptUploadMaxBytes();
    const tooBig = ok.find((f) => (Number(f.size) || 0) > maxBytes);
    if (tooBig) {
      paintScriptPending(`${tooBig.name || "File"} is too large — max ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      return;
    }
    const { format } = scriptsPage(); // the page the files were dropped on, even if the owner moves on
    // Swap the "ready to post" row for one progress row per script.
    pendingScriptFiles = [];
    const pendingWrap = $(".crm-studio-script-pending-wrap");
    if (pendingWrap) pendingWrap.innerHTML = scriptPendingHTML();
    const entries = await runUploads("scripts", ok, async (f, entry, onProgress) => {
      const id = studioUid("script");
      const mediaKey = studioMediaKey(id, f.name || "script.pdf");
      const logicalMime = scriptLogicalMime(f);
      const typed = new File([f], f.name || "script.pdf", { type: scriptUploadMime(logicalMime) });
      // /api/media stores in R2 when bound; otherwise SALES KV for creator-studio/* scripts.
      await putStudioScriptRemote(mediaKey, typed, onProgress);
      entry.state = "saving";
      await registerRemoteStudioItem("scripts", staff.email, {
        id,
        name: f.name || "script.pdf",
        size: f.size || 0,
        mime: logicalMime,
        mediaKey,
        source: "control",
        format
      });
      paintStudioList("scripts", staff);
    }, 3);
    await fetchRemoteStudio(staff.email).catch(() => {});
    const failed = entries.filter((e) => e.state === "error");
    if (isScriptsView(currentView())) renderScripts(rootForStudio(), staff);
    if (failed.length) {
      const msg = `${failed.length} script${failed.length === 1 ? "" : "s"} failed: ${failed.map((e) => `${e.name} (${e.error})`).join(", ")}`;
      const status = $("#crmStudioScriptStatus");
      if (status) status.textContent = msg;
      else alert(msg);
    }
  }

  /** Repaint just the file list + count of the scripts / recordings view (upload box untouched). */
  function paintStudioList(kind, staff) {
    const list = $(kind === "scripts" ? "#crmStudioScriptsList" : "#crmStudioRecordingsList");
    if (!list) return;
    const rows = kind === "scripts" ? pageScripts(staff.email) : studioRecordings(staff.email);
    list.innerHTML = fileListHTML(kind, rows);
    const count = list.closest(".crm-section")?.querySelector(".crm-studio-count");
    if (count) count.textContent = `${rows.length} file${rows.length === 1 ? "" : "s"}`;
  }

  async function addStudioFiles(kind, fileList, staff) {
    const files = Array.from(fileList || []);
    if (!files.length || !staff) return;
    // Scripts: owner desk only — stage for Post/Cancel (real creators never see the uploader)
    if (kind === "scripts") {
      // desk331: no "Post script" confirm step — chosen/dropped scripts upload right away.
      if (uploads.scripts) {
        alert("Scripts are already uploading. Please wait for them to finish.");
        return;
      }
      const tip = await stageScriptFiles(files);
      if (!pendingScriptFiles.length) return;
      await postPendingScripts(staff);
      if (tip) {
        const status = $("#crmStudioScriptStatus");
        if (status && !status.textContent) status.textContent = tip;
      }
      return;
    }
    if (kind === "recordings") {
      const accepted = files.filter(isVideoFile);
      const rejected = files.length - accepted.length;
      if (!accepted.length) {
        alert("Recording submissions accept video files only.");
        return;
      }
      if (rejected) alert(`${rejected} file(s) skipped — video formats only.`);
      if (uploads.recordings) {
        alert("An upload is already in progress. Please wait for it to finish.");
        return;
      }
      const mediaMsg = (raw) => (/media_missing|MEDIA R2|Media storage is not configured/i.test(String(raw || ""))
        ? RECORDINGS_MEDIA_MISSING_MSG
        : (raw || "Upload failed"));
      try {
        if (typeof mediaRemoteReady !== "function" || typeof putMediaRemote !== "function" || typeof RecordingUpload === "undefined") {
          throw new Error("Media upload is not available in this build");
        }
        const ready = await mediaRemoteReady();
        if (!ready) throw new Error(RECORDINGS_MEDIA_MISSING_MSG);
      } catch (err) {
        alert(mediaMsg(err && err.message));
        return;
      }
      const mail = studioEmailKey(staff.email);
      failedRecordings = failedRecordings.filter((f) => f.email !== mail || !accepted.includes(f.file));
      const kept = failedRecordings;
      // One progress row per video. Phones send one at a time, so each finished video is safe in the
      // list before the next starts; computers send two.
      let unlock;
      const finished = new Promise((done) => { unlock = done; });
      if (navigator.locks) navigator.locks.request(UPLOAD_LOCK, () => finished).catch(() => {});
      const running = runUploads("recordings", accepted, async (f, entry, onProgress) => {
        const typed = f.type ? f : new File([f], f.name || "take.mp4", { type: "video/mp4" });
        const signal = entry.ctrl ? entry.ctrl.signal : undefined;
        let fp = await videoFingerprint(f, mail);
        if (unfinishedActive.has(fp)) fp = ""; // the same video twice in one batch
        entry.fp = fp;
        const old = unfinishedRecord(fp, typed, mail);
        const item = old.item;
        if (fp) unfinishedActive.add(fp);
        try {
          if (!old.uploaded) {
            // desk399: small pieces that the server keeps and joins (js/recording-upload.js).
            const pieceSize = old.pieceSize || RecordingUpload.PIECE;
            if (fp) saveUnfinished(fp, { email: mail, item, pieceSize, resume: undefined });
            let shown = 0;
            if (old.frac) onProgress(Math.min(0.99, old.frac)); // continued: don't start the row at 0%
            await RecordingUpload.put(item.mediaKey, typed, (frac) => {
              onProgress(frac);
              if (fp && frac - shown >= 0.02 && !(signal && signal.aborted)) { shown = frac; saveUnfinished(fp, { frac }); }
            }, { signal, pieceSize, reopen: fp ? () => savedVideoFile(fp, item) : null });
            // Cancelled right as the file finished: don't add it to Recording Submissions.
            if (signal && signal.aborted) throw new Error("Media upload cancelled");
            saveUnfinished(fp, { email: mail, item, uploaded: true });
          }
          entry.uploaded = true;
          entry.state = "saving";
          await registerRecording(staff.email, item);
          saveUnfinished(fp, null);
        } catch (err) {
          if (signal && signal.aborted) saveUnfinished(fp, null);
          throw err;
        } finally {
          unfinishedActive.delete(fp);
        }
        // Show each finished video in the list right away; the rows stay above it.
        if (currentView() === "recording-submissions" && session()?.email === staff.email) paintStudioList("recordings", staff);
      }, typeof MEDIA_ON_PHONE !== "undefined" && MEDIA_ON_PHONE ? 1 : 2, { cancellable: true });
      const batch = uploads.recordings;
      keepVideosOnPhone(accepted, mail, (i) => uploads.recordings === batch && /^(queued|uploading)$/.test(batch.files[i].state));
      const entries = await running;
      unlock();
      // Cancelled while still waiting: forget it, so it does not come back by itself.
      for (let i = 0; i < entries.length; i += 1) {
        if (entries[i].state === "cancelled" && entries[i].fp === undefined) saveUnfinished(await videoFingerprint(accepted[i], mail), null);
      }
      // Kept on screen with "Try again" (it continues from where it stopped).
      failedRecordings = kept.concat(entries.flatMap((e, i) => (e.state === "error"
        ? [{ file: accepted[i], fp: e.fp || "", uploaded: !!e.uploaded, name: e.name, size: e.size, error: mediaMsg(e.error), email: mail }]
        : [])));
      // desk399: the phone let go of the video but its saved copy is here: a reload can read it again.
      const lost = entries.some((e) => e.state === "error" && e.code === "MEDIA_FILE_GONE" && e.fp && (unfinishedAll()[e.fp] || {}).saved);
      if (lost && !isOwnerDesk() && currentView() === "recording-submissions"
        && Date.now() - Number(sessionStorage.getItem("bizgarhUploadReload") || 0) > 120000) {
        sessionStorage.setItem("bizgarhUploadReload", String(Date.now()));
        location.reload();
        return;
      }
      // Parallel saves can answer out of order — re-read the final list once.
      await fetchRemoteStudio(staff.email).catch(() => {});
      // Only repaint if the creator is still on this view (they may have navigated away).
      if (currentView() === "recording-submissions") renderRecordings(rootForStudio(), staff);
      const failed = entries.filter((e) => e.state === "error" && !e.uploaded).length;
      if (entries.some((e) => e.state === "error" && e.uploaded)) {
        alert("The video is uploaded but not in your list yet. It is added by itself when you sign in and open this page again. No need to upload it again.");
      }
      if (failed) alert(`${failed} video${failed === 1 ? " was" : "s were"} not uploaded. Tap “Try again” to continue from where it stopped.`);
      return;
    }
    if (kind === "study") {
      addStudyFiles(files, staff);
    }
  }

  function rootForStudio() {
    if (isOwnerDesk() && ownerMode?.host) return ownerMode.host.querySelector("#crmView");
    return $("#crmView");
  }

  async function deleteStudioItem(kind, id, staff) {
    if (!staff || !id) return;
    if (kind === "scripts" || kind === "recordings") {
      const rows = kind === "scripts" ? studioScripts(staff.email) : studioRecordings(staff.email);
      const row = rows.find((r) => r.id === id);
      if (row && (row.source === "control" || row.readOnly)) {
        // Creators cannot delete Control-posted scripts; owner desk can.
        if (!(kind === "scripts" && canOwnerPostScripts())) {
          alert("Scripts posted from Control are read-only.");
          return;
        }
      }
      try {
        await deleteRemoteStudioItem(kind, staff.email, id);
      } catch (err) {
        alert(err.message || "Could not delete");
        return;
      }
      const prev = studioBlobs.get(id);
      if (prev?.url) try { URL.revokeObjectURL(prev.url); } catch { /* ignore */ }
      studioBlobs.delete(id);
      if (kind === "scripts") renderScripts(rootForStudio(), staff);
      else renderRecordings(rootForStudio(), staff);
      return;
    }
    if (kind === "library") {
      const row = studioLibrary(staff.email).find((r) => r.id === id);
      const next = studioLibrary(staff.email).filter((r) => r.id !== id);
      writeStudioBucket(STUDIO_LIBRARY_KEY, staff.email, next);
      [id, row?.pdfId].filter(Boolean).forEach((bid) => {
        const prev = studioBlobs.get(bid);
        if (prev?.url) try { URL.revokeObjectURL(prev.url); } catch { /* ignore */ }
        studioBlobs.delete(bid);
      });
      renderContentLibrary($("#crmView"), staff);
      return;
    }
    if (kind === "study") {
      deleteStudyItem(id, staff);
    }
  }


  function socialLinks(email) {
    try {
      const all = JSON.parse(localStorage.getItem(SOCIAL_KEY) || "{}");
      const row = all[email] || all[String(email || "").toLowerCase()] || {};
      return {
        youtube: row.youtube || "",
        instagram: row.instagram || "",
        facebook: row.facebook || ""
      };
    } catch {
      return { youtube: "", instagram: "", facebook: "" };
    }
  }

  function saveSocialLinks(email, links) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(SOCIAL_KEY) || "{}"); } catch { all = {}; }
    all[email] = links;
    localStorage.setItem(SOCIAL_KEY, JSON.stringify(all));
  }

  function socialCache(email) {
    try {
      const all = JSON.parse(localStorage.getItem(SOCIAL_CACHE_KEY) || "{}");
      return all[email] || {};
    } catch { return {}; }
  }

  function saveSocialCache(email, platforms) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(SOCIAL_CACHE_KEY) || "{}"); } catch { all = {}; }
    all[email] = platforms;
    localStorage.setItem(SOCIAL_CACHE_KEY, JSON.stringify(all));
  }

  function icon(name) {
    const paths = {
      dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
      user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 19c1.2-3.2 3.5-5 7-5s5.8 1.8 7 5"/>',
      posts: '<path d="M5 5h14v14H5z"/><path d="M8 9h8M8 12h8M8 15h5"/>',
      feeds: '<path d="M5 7h14M5 12h14M5 17h10"/>',
      followers: '<circle cx="9" cy="8" r="3"/><circle cx="16" cy="9" r="2.4"/><path d="M4 19c.4-3 2.4-5 5-5s4.6 2 5 5"/><path d="M14 19c.2-2 1.4-3.4 3.4-3.6"/>',
      link: '<path d="M9 12a4 4 0 0 1 0-5.7l1.4-1.4a4 4 0 0 1 5.7 5.7L15 12"/><path d="M15 12a4 4 0 0 1 0 5.7l-1.4 1.4a4 4 0 1 1-5.7-5.7L9 12"/>',
      channels: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M10 9.5v5l5-2.5-5-2.5Z"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      bell: '<path d="M6.4 16h11.2"/><path d="M7 16v-5.1a5 5 0 0 1 10 0V16"/><path d="M10.2 16.2a1.8 1.8 0 0 0 3.6 0"/>',
      cap: '<path d="M3 10 12 5l9 5-9 5-9-5Z"/><path d="M7 12v4c0 1.5 2.2 3 5 3s5-1.5 5-3v-4"/>',
      pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
      wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="14" r="1.4"/>',
      file: '<path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5"/>',
      scissors: '<circle cx="7" cy="7" r="2.5"/><circle cx="7" cy="17" r="2.5"/><path d="m10 8 10 10M10 16 20 6"/>',
      eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
      eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5"/><path d="M9.9 5.1A10.4 10.4 0 0 1 12 4.8c6.5 0 10 7.2 10 7.2a17.4 17.4 0 0 1-4.1 4.7"/><path d="M6.1 6.1C3.7 7.7 2 12 2 12s3.5 7.2 10 7.2a10.2 10.2 0 0 0 4.1-.9"/>',
      check: '<path d="m6.5 12.2 3.4 3.4 7.6-7.6"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      clapper: '<path d="M4 10h16v10H4z"/><path d="m4 10 3.2-5.2 3 1.8L7 10"/><path d="m10.2 6.6 3 1.8L10.8 14"/><path d="m16.2 6.4 3.2 1.9L17 10"/><path d="M4 14h16"/>',
      book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5A2.5 2.5 0 0 1 20 21.5Z"/>',
      life: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
      chevron: '<path d="m6 9 6 6 6-6"/>',
      yt: '<path fill="currentColor" d="M23.5 7.2a2.9 2.9 0 0 0-2-2C19.5 4.7 12 4.7 12 4.7s-7.5 0-9.5.5a2.9 2.9 0 0 0-2 2A30 30 0 0 0 .1 12a30 30 0 0 0 .4 4.8 2.9 2.9 0 0 0 2 2c2 .5 9.5.5 9.5.5s7.5 0 9.5-.5a2.9 2.9 0 0 0 2-2A30 30 0 0 0 23.9 12a30 30 0 0 0-.4-4.8ZM9.8 15.5V8.5L16 12l-6.2 3.5Z"/>',
      ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/>',
      fb: '<path fill="currentColor" d="M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h2.6L16 12h-3v-2c0-.6.4-1 1-1Z"/>'
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.dash}</svg>`;
  }

  function getTheme() {
    try {
      if (isOwnerDesk() || document.documentElement.classList.contains("control-html")) {
        const ctl = localStorage.getItem("controlTheme");
        if (ctl === "dark" || ctl === "light") return ctl;
        return "light";
      }
      const t = localStorage.getItem(THEME_KEY);
      return t === "light" ? "light" : "dark";
    } catch {
      return (isOwnerDesk() || document.documentElement.classList.contains("control-html")) ? "light" : "dark";
    }
  }

  function prefersReduceMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      return false;
    }
  }

  /**
   * Structurally guarantee the dual-layer mesh exists and is animating.
   * Survives hard refresh, theme toggle, login↔desk, and accidental DOM loss.
   */
  function ensureCrmMesh(opts) {
    // Never mount the Creator CRM mesh on /control — Control already has #adMesh.
    if (isOwnerDesk() || document.documentElement.classList.contains("control-html")) {
      const stray = document.getElementById("crmMesh");
      if (stray && stray.parentNode) stray.parentNode.removeChild(stray);
      return null;
    }
    const restart = !!(opts && opts.restart);
    const reduce = prefersReduceMotion();
    document.documentElement.setAttribute("data-crm-reduce-motion", reduce ? "1" : "0");

    let mesh = document.getElementById("crmMesh") || document.querySelector(".crm-mesh");
    if (!mesh) {
      mesh = document.createElement("div");
      mesh.className = "crm-mesh";
      mesh.id = "crmMesh";
      mesh.setAttribute("aria-hidden", "true");
      document.body.insertBefore(mesh, document.body.firstChild);
    } else if (mesh.parentElement !== document.body || mesh !== document.body.firstElementChild) {
      document.body.insertBefore(mesh, document.body.firstChild);
    }

    let layerA = mesh.querySelector(".crm-mesh-layer-a");
    let layerB = mesh.querySelector(".crm-mesh-layer-b");
    let waves = mesh.querySelector(".crm-mesh-waves");
    if (!layerA) {
      layerA = document.createElement("div");
      layerA.className = "crm-mesh-layer crm-mesh-layer-a";
      mesh.appendChild(layerA);
    }
    if (!layerB) {
      layerB = document.createElement("div");
      layerB.className = "crm-mesh-layer crm-mesh-layer-b";
      mesh.appendChild(layerB);
    }
    if (!waves) {
      waves = document.createElement("div");
      waves.className = "crm-mesh-waves";
      waves.setAttribute("aria-hidden", "true");
      mesh.appendChild(waves);
    }

    // Keep backdrop base in sync with theme (FOUC + inline style)
    const base = getTheme() === "light" ? "#eef8ff" : "#0c1834";
    document.documentElement.style.background = base;
    mesh.style.backgroundColor = base;

    if (reduce) {
      mesh.classList.remove("is-restarting");
      return mesh;
    }

    const kick = () => {
      mesh.classList.add("is-restarting");
      // Force reflow so removing the class restarts CSS animations
      void mesh.offsetWidth;
      mesh.classList.remove("is-restarting");
      [layerA, layerB, waves].forEach((el) => {
        if (!el) return;
        el.style.animationPlayState = "running";
      });
    };

    if (restart) kick();
    else {
      // Ensure play-state even without a full restart
      [layerA, layerB, waves].forEach((el) => {
        if (!el) return;
        el.style.animationPlayState = "running";
      });
    }
    return mesh;
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    // On Control (owner CRM embed or any leftover call after unmount), never take over page mesh/theme.
    if (isOwnerDesk() || document.documentElement.classList.contains("control-html")) {
      try { localStorage.setItem("controlTheme", next); } catch { /* ignore */ }
      const desk = ownerMode && ownerMode.host && ownerMode.host.querySelector(".owner-crm-desk");
      if (desk) desk.setAttribute("data-crm-theme", next);
      const scope = (ownerMode && ownerMode.host) || document;
      $$(".crm-theme-toggle", scope).forEach((el) => el.setAttribute("data-theme", next));
      try {
        document.documentElement.setAttribute("data-control-theme", next);
        document.documentElement.style.colorScheme = next;
        document.documentElement.style.background = next === "dark" ? "#0c1834" : "#eef8ff";
        document.documentElement.removeAttribute("data-crm-theme");
      } catch { /* ignore */ }
      ensureCrmMesh(); // removes any stray #crmMesh on Control
      if (typeof ensureControlMesh === "function") {
        try { ensureControlMesh({ restart: false }); } catch { /* ignore */ }
      }
      return;
    }
    const prev = document.documentElement.getAttribute("data-crm-theme");
    const changed = prev !== next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
    document.documentElement.setAttribute("data-crm-theme", next);
    document.documentElement.style.colorScheme = next;
    document.documentElement.style.background = next === "light" ? "#eef8ff" : "#0c1834";
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", next);
    $$(".crm-theme-toggle").forEach((el) => el.setAttribute("data-theme", next));
    // Only hard-restart on real theme flips — renderShell() calls applyTheme every nav
    ensureCrmMesh({ restart: changed });
  }

  function themeToggleHTML(id) {
    const t = getTheme();
    return `<button type="button" class="crm-theme-toggle" id="${esc(id || "")}" data-theme="${t}" aria-label="Theme toggle" title="Switch theme">
      <span class="crm-theme-knob" aria-hidden="true"></span>
      <span class="crm-theme-opt" data-val="dark">DARK</span>
      <span class="crm-theme-opt" data-val="light">LIGHT</span>
    </button>`;
  }

  function clearLoginFields() {
    const email = $("#crmEmail");
    const pass = $("#crmPassword");
    const totp = $("#crmTotp");
    if (email) {
      email.value = "";
      email.removeAttribute("value");
      email.setAttribute("autocomplete", "off");
      email.setAttribute("readonly", "readonly");
      setTimeout(() => { try { email.removeAttribute("readonly"); } catch { /* ignore */ } }, 50);
    }
    if (pass) {
      pass.value = "";
      pass.removeAttribute("value");
      pass.setAttribute("autocomplete", "new-password");
    }
    if (totp) totp.value = "";
  }

  function showLogin(errMsg) {
    const login = $("#crmLogin");
    const app = $("#crmApp");
    if (login) login.classList.remove("crm-hidden");
    if (app) app.classList.add("crm-hidden");
    clearLoginFields();
    const err = $("#crmLoginErr");
    if (err) err.textContent = errMsg || "";
    ensureCrmMesh({ restart: true });
  }

  function usesLuckyStudio(s) {
    // desk373: Control → CRM → Lucky shows the very same studio Lucky gets on /creator.
    if (isOwnerDesk()) return !!(window.LuckyStudio && LuckyStudio.mountOwner && LuckyStudio.isLucky(ownerMode.staff));
    if (document.documentElement.classList.contains("control-html")) return false;
    const staff = s || session();
    if (typeof AdminCore !== "undefined" && AdminCore.isLuckyYadavStaff) {
      return !!AdminCore.isLuckyYadavStaff(staff);
    }
    if (window.LuckyStudio && typeof LuckyStudio.isLucky === "function") {
      return !!LuckyStudio.isLucky(staff);
    }
    return false;
  }

  function showApp() {
    const login = $("#crmLogin");
    const app = $("#crmApp");
    if (login) login.classList.add("crm-hidden");
    if (app) app.classList.remove("crm-hidden");
    // Lucky Yadav only: Editor-style Creator Studio. Never a default for other sub-admins.
    if (usesLuckyStudio() && window.LuckyStudio && typeof LuckyStudio.activate === "function") {
      LuckyStudio.activate();
      ensureCrmMesh({ restart: true });
      return;
    }
    if (window.LuckyStudio && typeof LuckyStudio.deactivate === "function") {
      try { LuckyStudio.deactivate(); } catch { /* ignore */ }
    }
    renderShell();
    ensureCrmMesh({ restart: true });
    // One-shot: migrate in-memory local studio blobs to durable storage when possible.
    const s = session();
    if (s) resumeSavedVideos(s); // desk382: whichever page of the CRM opens
    if (s && !window.__crmStudioMigrated) {
      window.__crmStudioMigrated = true;
      migrateLocalStudioIfPossible(s).catch(() => {});
    }
    // Learners' watch progress lives on the server; pull it once and repaint if it changed.
    if (!window.__bgProgressPulled && typeof AdminCore !== "undefined" && typeof AdminCore.hydrateLearnerProgress === "function") {
      window.__bgProgressPulled = true;
      AdminCore.hydrateLearnerProgress().then((changed) => {
        if (changed) { try { renderShell(); } catch (_) {} }
      }).catch(() => {});
    }
  }

  function navSections() {
    const settingsItems = isOwnerDesk()
      ? [
          { id: "theme", label: "Theme", action: "theme-sidebar" },
          { id: "profile", label: "Profile" },
          { id: "logout", label: "Back to list", action: "logout" }
        ]
      : [
          { id: "theme", label: "Theme", action: "theme-sidebar" },
          { id: "profile", label: "Profile" },
          { id: "logout", label: "Logout", action: "logout" }
        ];
    return [
      {
        id: "crm-tutorial",
        label: "CRM Tutorial",
        icon: "channels",
        direct: true, // desk422: one click opens the page, there is no list under it
        items: [{ id: "crm-tutorial", label: "CRM Tutorial" }]
      },
      {
        id: "overview",
        label: "Overview",
        icon: "dash",
        items: [
          { id: "dashboard", label: "Dashboard" },
          { id: "analytics", label: "Analytics" },
          { id: "students", label: "Students" }
        ]
      },
      {
        id: "creator-studio",
        label: "Creator Studio",
        icon: "clapper",
        items: [
          { id: "scripts", label: "Short Video Scripts" },
          { id: "long-scripts", label: "Long Video Scripts" },
          { id: "recording-submissions", label: "Recording Submissions" },
          { id: "editing-queue", label: "Editing Queue" },
          { id: "content-library", label: "Content Library" }
        ]
      },
      {
        id: "finance",
        label: "Finance",
        icon: "wallet",
        items: [
          { id: "today-revenue", label: "Today Revenue" },
          { id: "commission", label: "Commission" },
          { id: "pending-payout", label: "Pending Payout" },
          { id: "payout", label: "Payout" },
          { id: "revenue-reports", label: "Revenue Reports" }
        ]
      },
      {
        id: "courses-learning",
        label: "Courses & Learning",
        icon: "book",
        items: [
          { id: "courses", label: "Courses" },
          { id: "mentorship", label: "Mentorship" },
          { id: "webinars", label: "Webinars" }
        ]
      },
      {
        id: "support",
        label: "Support",
        icon: "life",
        items: [
          { id: "tickets", label: "Tickets" },
          { id: "queries", label: "Queries" }
        ]
      },
      {
        id: "settings",
        label: "Settings",
        icon: "settings",
        items: settingsItems
      }
    ];
  }

  function flatNavItems() {
    return navSections().flatMap((sec) => sec.items.map((it) => ({ ...it, section: sec.id })));
  }

  function findNavItem(id) {
    return flatNavItems().find((n) => n.id === id) || null;
  }

  function sectionForView(view) {
    const hit = findNavItem(view);
    return hit ? hit.section : "overview";
  }

  function getOpenSection(view) {
    // Prefer the section that owns the current view so nav always reveals context.
    // Accordion clicks update DOM until the next shell render.
    try {
      const saved = localStorage.getItem(ACCORDION_KEY);
      if (saved && navSections().some((s) => s.id === saved)) {
        const owned = sectionForView(view);
        if (!owned || saved === owned) return saved;
      }
    } catch { /* ignore */ }
    return sectionForView(view) || "overview";
  }

  function setOpenSection(id) {
    try {
      if (id) localStorage.setItem(ACCORDION_KEY, id);
      else localStorage.removeItem(ACCORDION_KEY);
    } catch { /* ignore */ }
  }

  function unreadNotes(email) {
    if (typeof myNotes !== "function") return [];
    return myNotes(email).filter((n) => !n.read).slice(0, 20);
  }

  function normalizeCrmViewId(raw) {
    const h = String(raw || "").replace(/^#/, "").trim();
    if (!h || h === "settings" || h === "theme" || h === "logout") return "dashboard";
    // Review & Approval removed — flow lives in Editing Queue + Content Library
    if (h === "review-approval") return "editing-queue";
    // desk202 renames / removals
    if (h === "assignments" || h === "classroom-lms") return "courses";
    if (h === "revenue-orders" || h === "refunds" || h === "pending-payments") return "today-revenue";
    if (h === "commissions") return "commission";
    if (h === "payouts") return "payout";
    return h;
  }

  function currentView() {
    if (isOwnerDesk()) return normalizeCrmViewId(ownerMode.view || "dashboard");
    return normalizeCrmViewId(location.hash);
  }

  // Prevent goView + hashchange from painting the shell twice (crmFadeUp flicker).
  let __crmHashRenderLock = false;
  function withHashRenderLock(fn) {
    __crmHashRenderLock = true;
    try { fn(); } finally {
      // Release after the hashchange macrotask (queueMicrotask was too early → double paint).
      setTimeout(() => { __crmHashRenderLock = false; }, 0);
    }
  }

  function goView(id) {
    const next = String(id || "dashboard").replace(/^#/, "");
    if (next === "logout") {
      doLogout();
      return;
    }
    // Theme lives only in the sidebar toggle — never open a main Theme panel
    if (next === "theme") {
      setOpenSection("settings");
      if (!isOwnerDesk() && String(location.hash || "").replace(/^#/, "") === "theme") {
        withHashRenderLock(() => { location.hash = "dashboard"; });
      }
      renderShell();
      return;
    }
    if (isOwnerDesk()) {
      ownerMode.view = normalizeCrmViewId(next);
      renderShell();
      return;
    }
    if (currentView() === next) {
      renderShell();
      return;
    }
    withHashRenderLock(() => {
      location.hash = next;
      // hashchange may be ignored in some automation hosts — render explicitly once
      renderShell();
    });
  }

  function doLogout() {
    if (isOwnerDesk()) {
      const back = ownerMode && ownerMode.onBack;
      unmountOwnerDesk();
      if (typeof back === "function") back();
      return;
    }
    if (typeof AdminCore !== "undefined" && AdminCore.logout) AdminCore.logout();
    else if (typeof clearStaffSession === "function") clearStaffSession();
    location.hash = "";
    showLogin();
  }

  function renderSideNav(view) {
    const side = isOwnerDesk()
      ? (ownerMode.host && ownerMode.host.querySelector("#crmSideNav"))
      : $("#crmSideNav");
    if (!side) return;
    const openId = getOpenSection(view);
    side.innerHTML = navSections().map((sec) => {
      if (sec.direct) {
        const on = view === sec.items[0].id;
        return `<div class="crm-nav-group">
        <button type="button" class="crm-nav-head${on ? " on" : ""}" data-crm-nav="${sec.items[0].id}"${on ? ' aria-current="page"' : ""}>
          <span class="crm-nav-ico">${icon(sec.icon)}</span>
          <span class="crm-nav-label">${esc(sec.label)}</span>
        </button>
      </div>`;
      }
      const open = sec.id === openId;
      const subs = sec.items.map((it) => {
        if (it.id === "theme" || it.action === "theme-sidebar") {
          return `<div class="crm-nav-theme-wrap">
            <div class="crm-nav-theme-label"><span>${esc(it.label)}</span></div>
            <div class="crm-nav-theme-row">${themeToggleHTML("crmThemeSide")}</div>
          </div>`;
        }
        return `<button type="button" data-crm-nav="${it.id}" class="${view === it.id ? "on" : ""}"><span>${esc(it.label)}</span></button>`;
      }).join("");
      return `<div class="crm-nav-group${open ? " open" : ""}" data-crm-section="${sec.id}">
        <button type="button" class="crm-nav-head" data-crm-accordion="${sec.id}" aria-expanded="${open ? "true" : "false"}">
          <span class="crm-nav-ico">${icon(sec.icon)}</span>
          <span class="crm-nav-label">${esc(sec.label)}</span>
        </button>
        <div class="crm-nav-sub">${subs}</div>
      </div>`;
    }).join("");
  }

  function renderOwnerBanner() {
    if (!isOwnerDesk()) return;
    const banner = ownerMode.host && ownerMode.host.querySelector("[data-owner-crm-banner]");
    if (!banner) return;
    const name = ownerMode.staff?.name || "Creator";
    banner.innerHTML = `
      <div class="owner-crm-banner" role="status">
        <div class="owner-crm-banner-copy">
          <strong>Viewing CRM of ${esc(name)} as Owner</strong>
          <span>Full edit power — you can view, add, edit, reassign, and delete in this scoped desk.</span>
        </div>
        <button type="button" class="crm-btn crm-btn-ghost" data-owner-crm-back>Back to list</button>
      </div>`;
  }

  function renderShell() {
    const s = session();
    if (!s) {
      if (isOwnerDesk()) return;
      return showLogin();
    }
    if (isOwnerDesk()) rememberOwnerView();
    if (isOwnerDesk() && usesLuckyStudio(s)) {
      renderOwnerBanner();
      if (LuckyStudio.isActive()) LuckyStudio.render();
      else LuckyStudio.mountOwner(ownerMode.host, ownerMode.staff);
      return;
    }
    // Lucky's custom desk owns the shell when active — keep standard Creator CRM untouched otherwise.
    if (usesLuckyStudio(s) && window.LuckyStudio && LuckyStudio.isActive && LuckyStudio.isActive()) {
      LuckyStudio.render();
      return;
    }
    if (usesLuckyStudio(s) && window.LuckyStudio && typeof LuckyStudio.activate === "function") {
      LuckyStudio.activate();
      return;
    }
    applyTheme(getTheme());
    if (isOwnerDesk()) renderOwnerBanner();
    const view = currentView();
    setOpenSection(sectionForView(view));
    renderSideNav(view);
    const scopeRoot = isOwnerDesk() ? ownerMode.host : document;
    const title = $("#crmPageTitle", scopeRoot);
    const sub = $("#crmPageSub", scopeRoot);
    const nav = findNavItem(view);
    const label = isScriptsView(view) ? "Scripts" : (nav?.label || "Dashboard"); // the card says Short / Long
    if (title) title.textContent = label;
    if (sub) {
      if (view === "dashboard") sub.textContent = "Creator-scoped metrics for your classrooms";
      else if (view === "analytics") sub.textContent = "Student and revenue analytics with spreadsheet detail sheets";
      else if (view === "students") sub.textContent = "Full student roster — open any row for the complete profile";
      else if (view === "profile") sub.textContent = "Display name · locked ID/referral · social API connect";
      else if (isScriptsView(view)) sub.textContent = ""; // the one Scripts line lives in the card
      else if (view === "recording-submissions") sub.textContent = "Drop raw video takes for the editing desk";
      else if (view === "editing-queue") sub.textContent = "View status for each cut — team updates the queue";
      else if (view === "content-library") sub.textContent = "Approved videos, captions, and PDF attachments";
      else if (view === "review-approval") sub.textContent = "Covered by Editing Queue and Content Library";
      else if (view === "today-revenue") sub.textContent = "Today revenue with nested View detail";
      else if (view === "commission" || view === "pending-payout" || view === "payout" || view === "revenue-reports") sub.textContent = "Excel-style finance ledger";
      else if (view === "courses") sub.textContent = "Your course cards — open for overview (no Buy Now)";
      else if (view === "mentorship") sub.textContent = "Your mentorship desks";
      else if (view === "webinars") sub.textContent = "Your live webinars";
      else if (view === "tickets") sub.textContent = "Raise and track support tickets";
      else if (view === "queries") sub.textContent = "Creator FAQs";
      else if (view === "crm-tutorial") sub.textContent = "";
      else sub.textContent = "Creator CRM module";
    }
    const who = $("#crmWho", scopeRoot);
    if (who) {
      const whoLabel = creatorHeaderLabel(s);
      who.setAttribute("role", "button");
      who.setAttribute("tabindex", "0");
      who.setAttribute("data-crm-open-profile", "1");
      who.setAttribute("aria-label", "Open profile");
      who.title = "Open profile";
      who.innerHTML = `
        <img src="${esc(creatorAvatar(whoLabel.linked))}" alt="">
        <span><b>${esc(whoLabel.name)}</b><small>${esc(whoLabel.loginId)}</small></span>`;
    }
    const badge = $("#crmBellBadge", scopeRoot);
    const notes = unreadNotes(s.email);
    if (badge) {
      badge.textContent = notes.length ? String(notes.length) : "";
      badge.classList.toggle("crm-hidden", !notes.length);
    }
    renderView(view);
  }


  /* ——— desk202: Finance / Course Learning / Support / Profile helpers ——— */

  function socialApiState(email) {
    try {
      const all = JSON.parse(localStorage.getItem(SOCIAL_API_KEY) || "{}");
      const row = all[String(email || "").toLowerCase()] || {};
      return {
        youtube: !!row.youtube,
        instagram: !!row.instagram,
        facebook: !!row.facebook
      };
    } catch {
      return { youtube: false, instagram: false, facebook: false };
    }
  }

  function saveSocialApiState(email, next) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(SOCIAL_API_KEY) || "{}"); } catch { all = {}; }
    all[String(email || "").toLowerCase()] = {
      youtube: !!next.youtube,
      instagram: !!next.instagram,
      facebook: !!next.facebook
    };
    localStorage.setItem(SOCIAL_API_KEY, JSON.stringify(all));
  }

  function profileExtras(email) {
    try {
      const all = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      return all[String(email || "").toLowerCase()] || {};
    } catch { return {}; }
  }

  function saveProfileExtras(email, next) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); } catch { all = {}; }
    all[String(email || "").toLowerCase()] = { ...(all[String(email || "").toLowerCase()] || {}), ...next };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(all));
  }

  function readStudyBucket(email) {
    return readStudioBucket(STUDY_KEY, email);
  }

  function writeStudyBucket(email, rows) {
    writeStudioBucket(STUDY_KEY, email, rows);
  }

  function studyMaterials(email) {
    const existing = readStudyBucket(email);
    if (!Array.isArray(existing)) {
      writeStudyBucket(email, []);
      return [];
    }
    const real = existing.filter((r) => !isStudioDemoRow(r));
    if (real.length !== existing.length) writeStudyBucket(email, real);
    return real;
  }

  function readTickets(email) {
    try {
      const all = JSON.parse(localStorage.getItem(TICKETS_KEY) || "{}");
      const rows = all[String(email || "").toLowerCase()];
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  }

  function creatorCommissionRate(staff) {
    if (typeof AdminCore !== "undefined" && AdminCore.normalizeStaff) {
      const n = AdminCore.normalizeStaff(staff);
      const r = Number(n?.commissionRate || n?.rate || 0);
      if (r) return r;
    }
    return 20;
  }

  function buildFinanceBundle(staff) {
    const summary = creatorSalesSummary(staff, "all");
    const orders = summary.ordersAll.slice().sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
    const paid = summary.paidOrdersAll.slice().sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
    const todayPaid = summary.todayOrders.slice().sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
    const todayRevenue = sumCreatorShare(todayPaid); // desk416: every revenue figure is the creator's 50%
    const rate = creatorCommissionRate(staff);

    // Commission lines: canonical deduped AdminCore commissions (1 per order) + any newer PAID orders lacking one.
    const rawComms = summary.commissionsAll;
    const coveredOrderIds = new Set(rawComms.map((c) => String(c.orderId || "")).filter(Boolean));
    const coveredPairs = new Set(rawComms.map((c) => {
      const em = String(c.studentEmail || c.email || (String(c.student || "").includes("@") ? c.student : "")).trim().toLowerCase();
      return em ? (em + "|" + String(c.courseId || "")) : "";
    }).filter(Boolean));
    let commissions = rawComms.map((c, i) => ({
      id: c.id || c.orderId || ("cm-" + i),
      type: c.type || "Course commission",
      source: c.source || c.course || courseTitle(c.courseId) || (c.referralCode || "—"),
      name: c.name || c.student || "—",
      email: c.email || c.studentEmail || "—",
      course: c.course || courseTitle(c.courseId),
      courseId: c.courseId || "",
      gross: Number(c.gross || c.amount || 0),
      rate: Number(c.rate || rate),
      amount: Number(c.final != null ? c.final : c.amount || 0),
      status: c.status || "ACCRUED",
      at: c.created || c.at
    }));
    paid.forEach((o, i) => {
      const pair = String(o.email || "").toLowerCase() + "|" + String(o.courseId || "");
      if ((o.id && coveredOrderIds.has(String(o.id))) || coveredPairs.has(pair)) return;
      const gross = Number(o.net != null ? o.net : o.amount || 0);
      const amount = Math.round(gross * (rate / 100));
      commissions.push({
        id: ("cm-kv-" + (o.id || i)).slice(0, 80),
        type: "Course commission",
        source: courseTitle(o.courseId),
        name: o.name || "—",
        email: o.email || "—",
        course: courseTitle(o.courseId),
        courseId: o.courseId,
        gross,
        rate,
        amount,
        status: "ACCRUED",
        at: o.at
      });
    });
    commissions.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
    const commissionTotal = commissions
      .filter((c) => String(c.status || "").toUpperCase() !== "REVERSED")
      .reduce((s, c) => s + Number(c.amount || 0), 0);

    // Pending / paid payouts — month-oriented rows
    let payoutRows = [];
    if (typeof payouts === "function") {
      payoutRows = payouts().filter((p) => String(p.email || "").toLowerCase() === String(staff.email || "").toLowerCase());
    }
    // Empty payout ledger until control / payouts store has real rows.
    const mappedPayouts = payoutRows.map((p) => {
      const at = p.at || p.created;
      const month = p.month || (at ? new Date(at).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : "—");
      return {
        id: p.id,
        month,
        course: p.course || p.note || "Course commission",
        amount: Number(p.amount || 0),
        status: String(p.status || "pending").toUpperCase(),
        method: p.method || "upi",
        at,
        note: p.note || p.ref || "—"
      };
    });
    const pendingRows = mappedPayouts.filter((r) => r.status === "PENDING" || r.status === "SCHEDULED");
    const paidOutRows = mappedPayouts.filter((r) => r.status === "PAID");

    // Revenue reports: per-month detail
    const byMonth = new Map();
    paid.forEach((o) => {
      const t = new Date(o.at || 0);
      if (!Number.isFinite(t.getTime()) || !t.getTime()) return;
      const key = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0");
      const label = t.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      const row = byMonth.get(key) || { monthKey: key, month: label, orders: 0, revenue: 0, students: new Set() };
      row.orders += 1;
      row.revenue += creatorShareOf(o); // desk416
      if (o.email) row.students.add(String(o.email).toLowerCase());
      byMonth.set(key, row);
    });
    let monthReport = Array.from(byMonth.values())
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map((r) => ({
        month: r.month,
        orders: r.orders,
        students: r.students.size,
        revenue: r.revenue
      }));
    // Keep month report empty when there are no paid sales.

    return {
      todayRevenue,
      todayPaid,
      todayRows: todayPaid.map((o) => ({
        id: o.id,
        name: o.name || "—",
        email: o.email || "—",
        course: courseTitle(o.courseId),
        amount: creatorShareOf(o),
        method: o.method || "upi",
        at: o.at,
        status: o.status || "PAID"
      })),
      commissions,
      commissionTotal,
      rate,
      pendingPayout: pendingRows.reduce((s, p) => s + Number(p.amount || 0), 0),
      paidPayout: paidOutRows.reduce((s, p) => s + Number(p.amount || 0), 0),
      pendingRows,
      paidOutRows,
      payoutRows: mappedPayouts,
      monthReport,
      periodRevenue: sumCreatorShare(paid.filter((o) => inLastDays(o.at, DEFAULT_PERIOD)))
    };
  }

  const FINANCE_TABLES = {
    commission: {
      title: "Commission",
      blurb: "What you earned — course commission and referral income line items.",
      columns: [
        { key: "type", label: "Type" },
        { key: "source", label: "Source" },
        { key: "name", label: "Student" },
        { key: "gross", label: "Gross", fmt: "inr" },
        { key: "rate", label: "Rate %", fmt: "pct" },
        { key: "amount", label: "Earned", fmt: "inr" },
        { key: "status", label: "Status" },
        { key: "at", label: "Date", fmt: "date" }
      ],
      rows: (b) => b.commissions
    },
    "pending-payout": {
      title: "Pending Payout",
      blurb: "Recent month amounts awaiting approval or the next payout window.",
      columns: [
        { key: "month", label: "Month" },
        { key: "course", label: "Source" },
        { key: "amount", label: "Amount", fmt: "inr" },
        { key: "status", label: "Status" },
        { key: "method", label: "Method" },
        { key: "at", label: "Raised", fmt: "date" },
        { key: "note", label: "Note" }
      ],
      rows: (b) => b.pendingRows
    },
    payout: {
      title: "Payout",
      blurb: "Historical course-commission payouts already paid out.",
      columns: [
        { key: "month", label: "Month" },
        { key: "course", label: "Course / source" },
        { key: "amount", label: "Paid", fmt: "inr" },
        { key: "method", label: "Method" },
        { key: "at", label: "Paid on", fmt: "date" },
        { key: "note", label: "Note" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.paidOutRows
    },
    "revenue-reports": {
      title: "Revenue Reports",
      blurb: "Per-month revenue detail for your attributed sales.",
      columns: [
        { key: "month", label: "Month" },
        { key: "orders", label: "Orders" },
        { key: "students", label: "Students" },
        { key: "revenue", label: "Revenue", fmt: "inr" }
      ],
      rows: (b) => b.monthReport
    }
  };

  const FINANCE_SHEETS = {
    "today-revenue": {
      title: "Today Revenue",
      columns: [
        { key: "id", label: "Order ID" },
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "course", label: "Course" },
        { key: "amount", label: "Amount", fmt: "inr" },
        { key: "method", label: "Method" },
        { key: "at", label: "Paid at", fmt: "date" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.todayRows,
      deep: {
        title: "Today Revenue — In-depth",
        columns: [
          { key: "id", label: "Order ID" },
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "course", label: "Course" },
          { key: "amount", label: "Amount", fmt: "inr" },
          { key: "method", label: "Method" },
          { key: "at", label: "Paid at", fmt: "date" },
          { key: "status", label: "Status" }
        ],
        rows: (b) => b.todayRows
      }
    }
  };

  function openFinanceSheet(sheetId, staff, level) {
    const def = FINANCE_SHEETS[sheetId];
    if (!def) return;
    const lvl = level === 2 ? 2 : 1;
    const deep = lvl === 2 && def.deep ? def.deep : null;
    const view = deep || def;
    const bundle = buildFinanceBundle(staff);
    const rows = (view.rows ? view.rows(bundle) : []) || [];
    const subtitle = deep
      ? `${rows.length} row${rows.length === 1 ? "" : "s"} · in-depth spreadsheet`
      : `${rows.length} row${rows.length === 1 ? "" : "s"} · spreadsheet detail`;
    const actions = deep
      ? `<button type="button" class="crm-btn crm-btn-ghost" data-crm-fin-back="${esc(sheetId)}" style="width:auto;padding:6px 12px">Back</button>
         <button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-close style="width:auto;padding:6px 12px">Close</button>`
      : `<button type="button" class="crm-btn crm-btn-ghost" data-crm-fin-deep="${esc(sheetId)}" style="width:auto;padding:6px 12px">View detail</button>
         <button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-close style="width:auto;padding:6px 12px">Close</button>`;
    let overlay = $("#crmSheetOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "crmSheetOverlay";
      overlay.className = "crm-sheet-overlay";
      document.body.appendChild(overlay);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeAnalyticsSheet();
      });
    }
    overlay.dataset.sheetId = sheetId;
    overlay.dataset.sheetLevel = String(lvl);
    overlay.dataset.sheetKind = "finance";
    overlay.innerHTML = `
      <div class="crm-sheet-panel${deep ? " crm-sheet-panel-deep" : ""}" role="dialog" aria-modal="true" aria-label="${esc(view.title)}">
        <header class="crm-sheet-head">
          <div>
            <h2>${esc(view.title)}</h2>
            <p>${subtitle}</p>
          </div>
          <div class="crm-sheet-actions">${actions}</div>
        </header>
        ${sheetTableHTML(view, rows)}
      </div>`;
  }

  function renderFinanceTableView(root, s, view) {
    const def = FINANCE_TABLES[view];
    if (!def) return;
    const b = buildFinanceBundle(s);
    const rows = def.rows(b) || [];
    root.innerHTML = `
      <div class="crm-panel-view crm-finance crm-finance-table">
        <div class="crm-welcome">
          <div>
            <h2>${esc(def.title)}</h2>
            <p>${esc(def.blurb)}</p>
          </div>
          <span class="crm-studio-count">${rows.length} row${rows.length === 1 ? "" : "s"}</span>
        </div>
        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>${esc(def.title)}</h3>
              <p>Excel-style ledger for this desk.</p>
            </div>
          </div>
          ${sheetTableHTML(def, rows)}
        </section>
      </div>`;
  }

  function renderFinance(root, s, view) {
    if (view === "commission" || view === "pending-payout" || view === "payout" || view === "revenue-reports") {
      return renderFinanceTableView(root, s, view);
    }
    const b = buildFinanceBundle(s);
    root.innerHTML = `
      <div class="crm-panel-view crm-analytics crm-finance">
        <div class="crm-welcome">
          <div>
            <h2>Today Revenue</h2>
            <p>Paid orders since midnight — open View detail for the spreadsheet.</p>
          </div>
        </div>
        <section class="crm-section crm-analytics-block">
          <div class="crm-metrics crm-analytics-metrics" style="grid-template-columns:minmax(0,1fr)">
            <article class="crm-metric crm-analytics-card on">
              <div class="crm-metric-head"><span>Today Revenue</span><div class="crm-metric-ico cyan">${icon("wallet")}</div></div>
              <b>${esc(inrCompact(b.todayRevenue))}</b>
              <div class="crm-metric-foot"><span class="crm-delta flat">${b.todayPaid.length} paid order${b.todayPaid.length === 1 ? "" : "s"} since midnight</span></div>
              <button type="button" class="crm-view-detail" data-crm-fin-sheet="today-revenue">View detail</button>
            </article>
          </div>
        </section>
        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>Today Revenue sheet</h3>
              <p>Preview rows — open View detail for the nested spreadsheet.</p>
            </div>
            <button type="button" class="crm-link-btn" data-crm-fin-sheet="today-revenue">View all</button>
          </div>
          ${sheetTableHTML(FINANCE_SHEETS["today-revenue"], b.todayRows, 8)}
        </section>
      </div>`;
  }

  function ownedCatalogCourses(staff) {
    const ids = new Set(ownedCourseIds(staff));
    const all = typeof allCourses === "function" ? allCourses() : [];
    return all.filter((c) => ids.has(c.id) || c.instructor === staff.name);
  }

  function ownedMentorships(staff) {
    const list = typeof mentorCatalogAll === "function" ? mentorCatalogAll()
      : (typeof MENTOR_PROGRAMS !== "undefined" ? MENTOR_PROGRAMS : []);
    return list.filter((p) => !p.unpublished && p.by === staff.name);
  }

  function ownedWebinars(staff) {
    const list = typeof allWebinars === "function" ? allWebinars()
      : (typeof WEBINARS !== "undefined" ? WEBINARS : []);
    return (Array.isArray(list) ? list : []).filter((w) => w.by === staff.name);
  }

  function savePct(price, old) {
    const p = Number(price || 0);
    const o = Number(old || 0);
    if (!o || o <= p) return 0;
    return Math.round(((o - p) / o) * 100);
  }

  function courseCoverArt(c) {
    const covers = typeof COVERS === "object" ? COVERS : {};
    return covers[c.cover] || { bg: "linear-gradient(135deg,#0f766e,#042f2e)", title: String(c.title || "COURSE").slice(0, 18).toUpperCase() };
  }

  function courseThumbBlock(c) {
    // Always resolve the live catalog course so modal/cards share /course?id=… banner.
    let course = c;
    if ((!c._kind || c._kind === "course") && c?.id && typeof allCourses === "function") {
      const live = allCourses().find((x) => x && x.id === c.id);
      if (live) course = { ...live, ...c, banner: live.banner || c.banner || "" };
    }
    const banner = (typeof courseBannerOf === "function" ? courseBannerOf(course) : "") || String(course?.banner || "").trim();
    if (banner && (!course._kind || course._kind === "course")) {
      return `<div class="crm-course-thumb crm-course-thumb-real has-banner">
        <div class="thumb has-banner">
          <img class="thumb-banner" src="${esc(banner)}" alt="">
          <span class="brand-badge" aria-hidden="true">B</span>
        </div>
      </div>`;
    }
    if (typeof courseThumbHTML === "function" && (!course._kind || course._kind === "course")) {
      return `<div class="crm-course-thumb crm-course-thumb-real">${courseThumbHTML(course)}</div>`;
    }
    const art = courseCoverArt(course);
    const photo = typeof photoFor === "function" ? photoFor(course.instructor) : "/img/bizgarh-avatar.png";
    return `<div class="crm-course-thumb" style="background:${esc(art.bg)}">
      <div class="cover-copy">${art.title}</div>
      <img class="person" src="${esc(photo)}" alt="">
      <span class="brand-badge">B</span>
    </div>`;
  }

  function courseCardHTML(c, kind) {
    const price = Number(c.price || 0);
    const old = Number(c.old || 0);
    const pct = savePct(price, old);
    const rating = c.rating || "4.8";
    return `<button type="button" class="crm-course-card" data-crm-course-open="${esc(kind)}" data-id="${esc(c.id)}">
      ${courseThumbBlock(c)}
      <div class="crm-course-body">
        <div class="crm-course-title-row">
          <b>${esc(c.title)}</b>
          <span class="crm-course-rating">★ ${esc(rating)}</span>
        </div>
        <div class="crm-course-price-row">
          <span class="now">${esc(inrFull(price))}</span>
          ${old ? `<span class="old">${esc(inrFull(old))}</span>` : ""}
          ${pct ? `<span class="save">SAVE ${pct}%</span>` : ""}
        </div>
      </div>
    </button>`;
  }

  function mentorshipAsCard(p) {
    return {
      id: p.id,
      title: p.title,
      instructor: p.by,
      rating: "4.8",
      price: p.price,
      old: p.old,
      hours: String(p.hours || p.weeks || "—"),
      cover: "mp",
      _kind: "mentorship",
      _raw: p
    };
  }

  function webinarAsCard(w) {
    return {
      id: w.id,
      title: w.title,
      instructor: w.by,
      rating: "4.7",
      price: w.free ? 0 : Number(w.price || 0),
      old: 0,
      hours: "1.0",
      cover: "web",
      _kind: "webinar",
      _raw: w
    };
  }

  function courseOverviewText(c) {
    if (c._kind === "mentorship") {
      return c._raw?.blurb || "Live multi-week mentorship desk with session recordings for enrolled learners.";
    }
    if (c._kind === "webinar") {
      return `Live webinar with ${c.instructor}. ${c._raw?.when ? "Scheduled " + c._raw.when + "." : ""} Process-first session — not tips.`;
    }
    const hours = c.hours || "—";
    const lessons = c.lessons || "—";
    return `${c.title} is a recorded Bizgarh classroom (${hours} hrs · ${lessons} lessons). Teach process, risk, and journals — education only.`;
  }

  function openCoursePopup(item, kind) {
    closeCoursePopup();
    const level = kind === "mentorship" ? "Mentorship desk" : kind === "webinar" ? "Live webinar" : "All Levels";
    const duration = kind === "webinar"
      ? "Live session"
      : kind === "mentorship"
        ? `${item._raw?.weeks || "—"} weeks · ${item._raw?.sessions || "—"} sessions`
        : `${item.hours || "—"} hrs of content`;
    const langs = "English, Hindi";
    const access = kind === "webinar" ? "Session + recording when uploaded" : kind === "mentorship" ? "Desk access while enrolled" : "1 Year Access";
    const cert = kind === "course" ? "Earn a Certificate" : kind === "webinar" ? "Participation certificate" : "Desk completion badge";
    const price = Number(item.price || 0);
    const rating = item.rating || "4.8";
    const overlay = document.createElement("div");
    overlay.id = "crmCourseOverlay";
    overlay.className = "crm-course-overlay";
    overlay.innerHTML = `
      <div class="crm-course-popup" role="dialog" aria-modal="true" aria-label="${esc(item.title)}">
        <header class="crm-course-popup-head">
          <h2>${esc(item.title)}</h2>
          <button type="button" class="crm-btn crm-btn-ghost" data-crm-course-close style="width:auto;padding:6px 12px">Close</button>
        </header>
        <div class="crm-course-popup-grid">
          <div class="crm-course-hero">
            ${courseThumbBlock(item)}
            <div class="crm-course-overview">
              <h3>Course overview</h3>
              <p>${esc(courseOverviewText(item))}</p>
            </div>
          </div>
          <aside class="crm-course-side">
            <ul>
              <li><span class="ico">${icon("cap")}</span>${esc(level)}</li>
              <li><span class="ico">${icon("pulse")}</span>${esc(duration)}</li>
              <li><span class="ico">${icon("life")}</span>${esc(langs)}</li>
              <li><span class="ico">${icon("eye")}</span>${esc(access)}</li>
              <li><span class="ico">${icon("check")}</span>${esc(cert)}</li>
            </ul>
            <div class="crm-course-side-price">${price ? esc(inrFull(price)) : "Free"}</div>
            <div class="crm-course-side-rating">★ ${esc(rating)}</div>
          </aside>
        </div>
      </div>`;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeCoursePopup();
    });
    document.body.appendChild(overlay);
  }

  function closeCoursePopup() {
    $("#crmCourseOverlay")?.remove();
  }

  function renderCourses(root, s) {
    const rows = ownedCatalogCourses(s);
    root.innerHTML = `
      <div class="crm-panel-view">
        <div class="crm-welcome">
          <div>
            <h2>Courses</h2>
            <p>Your published classrooms — open a card for overview and meta (no checkout).</p>
          </div>
          <span class="crm-studio-count">${rows.length} course${rows.length === 1 ? "" : "s"}</span>
        </div>
        ${rows.length ? `<div class="crm-course-grid">${rows.map((c) => courseCardHTML(c, "course")).join("")}</div>` : ""}
      </div>`;
  }

  function renderMentorship(root, s) {
    const rows = ownedMentorships(s).map(mentorshipAsCard);
    root.innerHTML = `
      <div class="crm-panel-view">
        <div class="crm-welcome">
          <div>
            <h2>Mentorship</h2>
            <p>Live desks attributed to you.</p>
          </div>
          ${rows.length ? `<span class="crm-studio-count">${rows.length}</span>` : ""}
        </div>
        ${rows.length ? `<div class="crm-course-grid">${rows.map((c) => courseCardHTML(c, "mentorship")).join("")}</div>` : ""}
      </div>`;
  }

  function renderWebinars(root, s) {
    const rows = ownedWebinars(s).map(webinarAsCard);
    root.innerHTML = `
      <div class="crm-panel-view">
        <div class="crm-welcome">
          <div>
            <h2>Webinars</h2>
            <p>Live sessions you host on Bizgarh.</p>
          </div>
          ${rows.length ? `<span class="crm-studio-count">${rows.length}</span>` : ""}
        </div>
        ${rows.length ? `<div class="crm-course-grid">${rows.map((c) => courseCardHTML(c, "webinar")).join("")}</div>` : ""}
      </div>`;
  }

  function renderStudyMaterials(root, s) {
    const rows = studyMaterials(s.email);
    root.innerHTML = `<div class="crm-panel-view crm-studio">
      <section class="crm-section">
        <div class="crm-section-head">
          <div>
            <h3>Study materials</h3>
            <p>Upload PDF, DOC, images, and other files for your learners — list stays on this desk.</p>
          </div>
          <span class="crm-studio-count">${rows.length} file${rows.length === 1 ? "" : "s"}</span>
        </div>
        ${dropzoneHTML("study", STUDY_ACCEPT, "Accepts PDF, DOC, images, and other study files")}
        <div class="crm-file-panel" id="crmStudyList">${fileListHTML("study", rows)}</div>
      </section>
    </div>`;
  }

  function addStudyFiles(fileList, staff) {
    if (!staff || !fileList?.length) return;
    const rows = studyMaterials(staff.email).slice();
    Array.from(fileList).forEach((file) => {
      const id = studioUid("study");
      rememberBlob(id, file);
      rows.unshift({
        id,
        name: file.name || "file",
        size: Number(file.size || 0),
        uploadedAt: new Date().toISOString(),
        demo: false,
        blobId: id
      });
    });
    writeStudyBucket(staff.email, rows);
    renderStudyMaterials($("#crmView"), staff);
  }

  function deleteStudyItem(id, staff) {
    const next = studyMaterials(staff.email).filter((r) => r.id !== id);
    writeStudyBucket(staff.email, next);
    const prev = studioBlobs.get(id);
    if (prev?.url) URL.revokeObjectURL(prev.url);
    studioBlobs.delete(id);
    renderStudyMaterials($("#crmView"), staff);
  }

  const CREATOR_FAQS = [
    { q: "How do I see today's revenue?", a: "Open Finance → Today Revenue. View detail opens the nested spreadsheet of paid orders since midnight." },
    { q: "When do payouts land?", a: "Pending Payout shows amounts awaiting approval or the next window. Paid rows appear under Payout once the desk marks them paid." },
    { q: "How is commission calculated?", a: "Commission uses your creator rate on attributed paid orders. Open Finance → Commission for line-level detail." },
    { q: "Where did Study materials go?", a: "Study materials was removed from Creator CRM. Course files stay on the public classroom; Creator Studio holds scripts and recordings." },
    { q: "Why is Mentorship empty?", a: "Mentorship and Webinar only list programs attributed to your creator name. If you have none, the section stays blank by design." },
    { q: "How do Platform Performance counts work?", a: "Connect YouTube / Instagram / Facebook under Settings → Profile (API install). Until connected, dashboard counts stay offline." },
    { q: "Can I edit my Creator ID or referral code?", a: "No. Those are admin-side only. You can edit display name and profile fields; ID and referral stay locked." },
    { q: "How do I raise a support ticket?", a: "Support → Tickets. Submit subject, category, description, and an optional attachment. It goes straight to the Bizgarh desk, and replies show in your ticket list." },
    { q: "Where did Assignments and Classroom go?", a: "Those CRM stubs were removed. Classroom delivery stays on the public Bizgarh site; Creator Studio handles scripts and recordings." },
    { q: "Who do I contact for editing queue status?", a: "Editing Queue is updated by the Bizgarh team. Use Support → Tickets if a status looks stuck." }
  ];

  /* desk419: tickets go to the desk (email + Control → Support Inbox) and come back from the server,
     so the creator sees them on every device. Before, they stayed in one browser. */
  const crmTickets = new Map(); // email → { rows, error }
  const mailKey = (email) => String(email || "").toLowerCase();

  async function loadCrmTickets(email) {
    const mail = mailKey(email);
    let next;
    try {
      const res = await fetch("/api/support?creator=" + encodeURIComponent(mail), { credentials: "same-origin", cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not load tickets.");
      next = { rows: data.tickets || [], error: "" };
    } catch (err) {
      next = { rows: (crmTickets.get(mail) || {}).rows || [], error: err && err.message ? err.message : "Could not load tickets." };
    }
    crmTickets.set(mail, next);
  }

  function ticketListHTML(email) {
    const st = crmTickets.get(mailKey(email));
    if (!st) return `<div class="crm-file-empty">Loading tickets…</div>`;
    const rows = st.rows.map((t) => `
      <article class="crm-ticket-row">
        <b>${esc(t.title)}</b>
        <span>${esc(t.category || "Other")} · ${esc(String(t.status || "OPEN").replace(/_/g, " "))} · ${esc(fmtDate(t.at))}${(t.attachments || []).length ? " · " + esc(t.attachments.map((a) => a.name).join(", ")) : ""}</span>
        <span style="white-space:pre-wrap">${esc(t.body)}</span>
        ${(t.replies || []).map((r) => `<span style="white-space:pre-wrap"><strong>Bizgarh desk · ${esc(fmtDate(r.at))}:</strong> ${esc(r.body)}</span>`).join("")}
      </article>`).join("");
    // Raised before desk419: never left this browser.
    const old = readTickets(email).map((t) => `
      <article class="crm-ticket-row">
        <b>${esc(t.subject)}</b>
        <span>${esc(t.category)} · ${esc(fmtDate(t.at))} · Not sent to the desk — please submit it again if you still need help.</span>
        <span style="white-space:pre-wrap">${esc(t.body)}</span>
      </article>`).join("");
    const error = st.error ? `<div class="crm-file-empty">${esc(st.error)}</div>` : "";
    return error + rows + old || `<div class="crm-file-empty">No tickets yet — submit the form above.</div>`;
  }

  function paintTickets(email) {
    const list = $("#crmTicketList");
    if (!list || list.dataset.email !== mailKey(email)) return;
    list.innerHTML = ticketListHTML(email);
    const st = crmTickets.get(mailKey(email));
    const n = st ? st.rows.length : 0;
    const count = $("#crmTicketCount");
    if (count) count.textContent = st ? `${n} ticket${n === 1 ? "" : "s"}` : "…";
  }

  async function sendCrmTicket(form, s) {
    const btn = form.querySelector('[type="submit"]');
    const msg = $("#crmTicketMsg");
    const say = (text, ok) => { if (msg) { msg.textContent = text; msg.style.color = ok ? "var(--crm-green)" : ""; } };
    const file = $("#crmTicketFile")?.files?.[0];
    const body = new FormData();
    body.set("source", "creator-crm");
    body.set("email", mailKey(s.email));
    body.set("name", String(profileExtras(s.email).name || (linkedControlStaff(s) || s).name || s.name || ""));
    body.set("subject", ($("#crmTicketSubject")?.value || "").trim());
    body.set("category", $("#crmTicketCat")?.value || "Other");
    body.set("message", ($("#crmTicketBody")?.value || "").trim());
    if (file) body.append("attachments", file);
    btn.disabled = true;
    say("Sending…", true);
    try {
      const res = await fetch("/api/support", { method: "POST", credentials: "same-origin", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not send the ticket. Please try again.");
      const mail = mailKey(s.email);
      const had = (crmTickets.get(mail) || {}).rows || [];
      crmTickets.set(mail, { rows: [data.ticket, ...had.filter((t) => t.id !== data.ticket.id)], error: "" });
      form.reset();
      say("Ticket sent to the Bizgarh desk.", true);
      paintTickets(mail);
    } catch (err) {
      say(err && err.message ? err.message : "Could not send the ticket. Please try again.", false);
    } finally {
      btn.disabled = false;
    }
  }

  function renderTickets(root, s) {
    root.innerHTML = `
      <div class="crm-panel-view">
        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>Tickets</h3>
              <p>Raise a complaint or problem — it goes straight to the Bizgarh desk, and only you see it here.</p>
            </div>
            <span class="crm-studio-count" id="crmTicketCount">…</span>
          </div>
          <form class="crm-ticket-form" id="crmTicketForm">
            <div class="crm-form-grid">
              <div class="crm-field"><label for="crmTicketSubject">Subject</label><input id="crmTicketSubject" required maxlength="120" placeholder="Short title"></div>
              <div class="crm-field"><label for="crmTicketCat">Category</label>
                <select id="crmTicketCat">
                  <option value="Payout">Payout</option>
                  <option value="Content">Content / Studio</option>
                  <option value="Students">Students</option>
                  <option value="Platform">Platform / API</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div class="crm-field full crm-ticket-desc"><label for="crmTicketBody">Description</label><textarea id="crmTicketBody" rows="6" required maxlength="5000" placeholder="What went wrong, and what should happen next?"></textarea></div>
              <div class="crm-field full"><label for="crmTicketFile">Attachment (optional)</label><input id="crmTicketFile" type="file"></div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="submit" class="crm-btn crm-btn-primary" style="width:auto;padding-inline:22px">Submit ticket</button>
              <span id="crmTicketMsg" class="crm-err" role="status"></span>
            </div>
          </form>
          <div class="crm-ticket-list" id="crmTicketList" data-email="${esc(mailKey(s.email))}"></div>
        </section>
      </div>`;
    paintTickets(s.email);
    loadCrmTickets(s.email).then(() => paintTickets(s.email));
    $("#crmTicketForm").onsubmit = (e) => {
      e.preventDefault();
      sendCrmTicket(e.currentTarget, s);
    };
  }

  function renderQueries(root) {
    root.innerHTML = `
      <div class="crm-panel-view">
        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>Queries</h3>
              <p>Bizgarh creator FAQs — finance, content, platform connect, and desk workflow.</p>
            </div>
          </div>
          <div class="crm-faq-list">
            ${CREATOR_FAQS.map((f) => `
              <details class="crm-faq-item">
                <summary>${esc(f.q)}</summary>
                <p>${esc(f.a)}</p>
              </details>`).join("")}
          </div>
        </section>
      </div>`;
  }


  /* ——— desk422: how to use the CRM, a video in Hindi and in English ——— */
  const TUTORIAL = {
    hi: { label: "हिन्दी", src: "/img/tutorial/crm-hindi-v1.mp4", poster: "/img/tutorial/crm-hindi-v1.jpg" },
    en: { label: "English", src: "/img/tutorial/crm-english-v1.mp4", poster: "/img/tutorial/crm-english-v1.jpg" }
  };
  const TUTORIAL_LANG_KEY = "crmTutorialLang";
  const TUTORIAL_HIDE_KEY = "crmTutorialCardHidden";

  function tutorialLang() {
    try { return localStorage.getItem(TUTORIAL_LANG_KEY) === "en" ? "en" : "hi"; } catch { return "hi"; }
  }

  function renderTutorial(root) {
    // The CRM repaints itself on live data; a video that is open must play on.
    if (root.querySelector("[data-crm-tutorial]")) return;
    const lang = tutorialLang();
    root.innerHTML = `
      <div class="crm-panel-view" data-crm-tutorial>
        <section class="crm-section crm-tutorial">
          <div class="crm-tutorial-langs" role="group" aria-label="Video language">
            ${Object.keys(TUTORIAL).map((k) => `<button type="button" class="crm-btn crm-btn-ghost" lang="${k}" data-crm-tutorial-lang="${k}" aria-pressed="${k === lang}">${TUTORIAL[k].label}</button>`).join("")}
          </div>
          <video controls playsinline preload="metadata" src="${TUTORIAL[lang].src}" poster="${TUTORIAL[lang].poster}" aria-label="CRM Tutorial"></video>
        </section>
      </div>`;
  }

  /** A language button, on the dashboard card or above the video: opens that video and plays it. */
  function playTutorial(lang) {
    const pick = TUTORIAL[lang] ? lang : "hi";
    try { localStorage.setItem(TUTORIAL_LANG_KEY, pick); } catch { /* ignore */ }
    if (currentView() !== "crm-tutorial") goView("crm-tutorial");
    const box = (isOwnerDesk() ? ownerMode.host : document).querySelector("[data-crm-tutorial]");
    const video = box && box.querySelector("video");
    if (!video) return;
    box.querySelectorAll("[data-crm-tutorial-lang]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-crm-tutorial-lang") === pick));
    });
    if (video.getAttribute("src") !== TUTORIAL[pick].src) {
      video.poster = TUTORIAL[pick].poster;
      video.src = TUTORIAL[pick].src;
    }
    const p = video.play();
    if (p && p.catch) p.catch(() => {}); // the play button is still there
  }

  /** The card on top of the creator's dashboard, until they close it. Not on Control. */
  function tutorialCard() {
    if (isOwnerDesk()) return "";
    try { if (localStorage.getItem(TUTORIAL_HIDE_KEY) === "1") return ""; } catch { /* ignore */ }
    return `<section class="crm-tutorial-card" aria-label="CRM Tutorial">
          <span class="crm-tutorial-ico">${icon("channels")}</span>
          <div class="crm-tutorial-copy">
            <h3>CRM कैसे चलाएँ?</h3>
            <p>पूरा CRM लगभग 6 मिनट में समझिए</p>
          </div>
          <div class="crm-tutorial-go">
            <button type="button" class="crm-btn crm-btn-primary" data-crm-tutorial-lang="hi">हिन्दी में देखें</button>
            <button type="button" class="crm-btn crm-btn-ghost" data-crm-tutorial-lang="en">Watch in English</button>
          </div>
          <button type="button" class="crm-tutorial-x" data-crm-tutorial-hide aria-label="Close" title="Close">×</button>
        </section>`;
  }

  function renderView(view) {
    const root = isOwnerDesk()
      ? (ownerMode.host && ownerMode.host.querySelector("#crmView"))
      : $("#crmView");
    if (!root) return;
    const s = session();
    if (!s) return;
    if (view === "profile") return renderProfile(root, s, view);
    if (view === "analytics") return renderAnalytics(root, s);
    if (view === "students") return renderStudents(root, s);
    // Studio views paint from cache instantly, then re-check the server in the background.
    if (STUDIO_VIEWS.has(view)) setTimeout(() => refreshStudioView(), 0);
    if (isScriptsView(view)) return renderScripts(root, s);
    if (view === "recording-submissions") return renderRecordings(root, s);
    if (view === "editing-queue") return renderEditingQueue(root, s);
    if (view === "content-library") return renderContentLibrary(root, s);
    if (view === "review-approval") {
      if (isOwnerDesk()) {
        ownerMode.view = "editing-queue";
        return renderEditingQueue(root, s);
      }
      location.hash = "editing-queue";
      return renderEditingQueue(root, s);
    }
    if (view === "today-revenue" || view === "commission" || view === "pending-payout" || view === "payout" || view === "revenue-reports") {
      return renderFinance(root, s, view);
    }
    if (view === "courses") return renderCourses(root, s);
    if (view === "mentorship") return renderMentorship(root, s);
    if (view === "webinars") return renderWebinars(root, s);
    if (view === "study-materials") {
      if (isOwnerDesk()) {
        ownerMode.view = "courses";
        return renderCourses(root, s);
      }
      location.hash = "courses";
      return renderCourses(root, s);
    }
    if (view === "tickets") return renderTickets(root, s);
    if (view === "queries") return renderQueries(root);
    if (view === "crm-tutorial") return renderTutorial(root);
    if (view !== "dashboard") {
      const label = findNavItem(view)?.label || "Section";
      root.innerHTML = `<div class="crm-panel-view crm-section"><div class="crm-stub">
        <h3>${esc(label)}</h3>
        <p>Coming soon — this nav shell is ready for the next creator CRM modules.</p>
        <p style="margin-top:12px"><button type="button" class="crm-link" data-crm-nav="dashboard">← Back to Dashboard</button></p>
      </div></div>`;
      return;
    }
    renderDashboard(root, s);
  }

  /** desk417: a dashboard card that opens its page from the side menu. */
  function goCard(cls, view) {
    return `class="${cls} crm-go" data-crm-nav="${view}" role="link" tabindex="0"`;
  }

  function renderDashboard(root, s) {
    const periodSel = Number(localStorage.getItem("crmPeriodDays") || DEFAULT_PERIOD);
    const m = computeMetrics(s, periodSel);
    const prod = productionStore(s.email);
    const first = String(s.name || "Creator").split(" ")[0];

    root.innerHTML = `
      <div class="crm-panel-view">
        ${tutorialCard()}
        <div class="crm-welcome">
          <div>
            <h2>Welcome back, ${esc(first)}!</h2>
            <p>Your creator desk — students, revenue, content, and social reach.</p>
          </div>
          <label class="crm-period">Last
            <select id="crmPeriod">
              <option value="7" ${periodSel === 7 ? "selected" : ""}>7 Days</option>
              <option value="30" ${periodSel === 30 ? "selected" : ""}>30 Days</option>
              <option value="90" ${periodSel === 90 ? "selected" : ""}>90 Days</option>
            </select>
          </label>
        </div>

        <div class="crm-metrics">
          <article ${goCard("crm-metric", "students")}>
            <div class="crm-metric-head"><span>Total Students</span><div class="crm-metric-ico purple">${icon("cap")}</div></div>
            <b>${fmtNum(m.totalStudents)}</b>
            <div class="crm-metric-foot">${deltaHTML(m.totalDelta)}${sparkSVG(m.sparks.total, "#a78bfa")}</div>
          </article>
          <article ${goCard("crm-metric", "students")}>
            <div class="crm-metric-head"><span>New Students</span><div class="crm-metric-ico blue">${icon("user")}</div></div>
            <b>${fmtNum(m.newStudents)}</b>
            <div class="crm-metric-foot">${deltaHTML(m.newDelta)}${sparkSVG(m.sparks.neu, "#38bdf8")}</div>
          </article>
          <article ${goCard("crm-metric", "students")}>
            <div class="crm-metric-head"><span>Active Students</span><div class="crm-metric-ico green">${icon("pulse")}</div></div>
            <b>${fmtNum(m.activeStudents)}</b>
            <div class="crm-metric-foot">${deltaHTML(m.activeDelta)}${sparkSVG(m.sparks.active, "#34d399")}</div>
          </article>
          <article ${goCard("crm-metric", "today-revenue")}>
            <div class="crm-metric-head"><span>Total Revenue</span><div class="crm-metric-ico cyan">${icon("wallet")}</div></div>
            <b>${inrFull(m.revenue)}</b>
            <div class="crm-metric-foot">${deltaHTML(m.revenueDelta)}${sparkSVG(m.sparks.revenue, "#67e8f9")}</div>
          </article>
        </div>

        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>Content Production</h3>
              <p>Read-only workflow counts set by Bizgarh admin on Control for this creator.</p>
            </div>
            <span class="crm-prod-ro-hint" id="crmProdSaveHint">Admin-controlled</span>
          </div>
          <div class="crm-prod crm-prod-readonly">
            <div ${goCard("crm-prod-card pending", "editing-queue")}>
              <div class="crm-prod-ico">${icon("file")}</div>
              <label>Scripts Pending</label>
              <b class="crm-prod-value">${Number(prod.scriptsPending) || 0}</b>
              <small>Waiting for shooting</small>
            </div>
            <div ${goCard("crm-prod-card editing", "editing-queue")}>
              <div class="crm-prod-ico">${icon("scissors")}</div>
              <label>In Editing</label>
              <b class="crm-prod-value">${Number(prod.inEditing) || 0}</b>
              <small>Being edited by team</small>
            </div>
            <div ${goCard("crm-prod-card approval", "editing-queue")}>
              <div class="crm-prod-ico">${icon("eye")}</div>
              <label>Awaiting Approval</label>
              <b class="crm-prod-value">${Number(prod.awaitingApproval) || 0}</b>
              <small>Action required</small>
            </div>
            <div ${goCard("crm-prod-card delivered", "editing-queue")}>
              <div class="crm-prod-ico">${icon("check")}</div>
              <label>Videos Delivered</label>
              <b class="crm-prod-value">${Number(prod.videosDelivered) || 0}</b>
              <small>Ready to download</small>
            </div>
          </div>
        </section>

        <section ${goCard("crm-section", "revenue-reports")}>
          <div class="crm-section-head">
            <div>
              <h3>Revenue Overview</h3>
              <p>Creator-attributed sales across the selected window.</p>
            </div>
          </div>
          <div class="crm-chart-wrap">${revenueChartSVG(m.series)}</div>
        </section>

        <section class="crm-section">
          <div class="crm-section-head">
            <div>
              <h3>Platform Performance</h3>
              <p>Live reach for YouTube, Instagram, and Facebook · 24h delta when a prior snapshot exists.</p>
            </div>
            <a href="#profile">API connect</a>
          </div>
          <div class="crm-platforms" id="crmPlatforms">${platformSkeleton()}</div>
        </section>
      </div>`;

    bindDashboard(s);
    loadPlatforms(s);
  }

  function revenueChartSVG(series) {
    const w = 640, h = 200, p = 28;
    const values = series.map((x) => x.revenue);
    const max = Math.max(...values, 1);
    const pts = values.map((v, i) => {
      const x = p + (i / Math.max(values.length - 1, 1)) * (w - p * 2);
      const y = h - p - (v / max) * (h - p * 2 - 10);
      return { x, y, v, label: series[i].label };
    });
    const line = pts.map((pt) => `${pt.x},${pt.y}`).join(" ");
    const fill = `${pts[0].x},${h - p} ${line} ${pts[pts.length - 1].x},${h - p}`;
    const dots = pts.map((pt) => `
      <circle cx="${pt.x}" cy="${pt.y}" r="3.5" fill="#38bdf8"/>
      <text x="${pt.x}" y="${pt.y - 10}" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="700">${inrCompact(pt.v)}</text>
      <text x="${pt.x}" y="${h - 8}" text-anchor="middle" fill="#64748b" font-size="10">${esc(pt.label)}</text>
    `).join("");
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Revenue overview">
      <polyline points="${fill}" fill="rgba(56,189,248,0.14)" stroke="none"></polyline>
      <polyline points="${line}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round"></polyline>
      ${dots}
    </svg>`;
  }

  function courseTitle(id) {
    const c = typeof allCourses === "function" ? allCourses().find((x) => x.id === id) : null;
    return c?.title || id || "—";
  }

  function coursePrice(id) {
    const c = typeof allCourses === "function" ? allCourses().find((x) => x.id === id) : null;
    return Number(c?.price || 0);
  }

  /** desk294: same My Learning formula as Control (AdminCore.learnerCourseProgress). */
  function courseProgressStats(email, courseId) {
    if (typeof AdminCore !== "undefined" && typeof AdminCore.learnerCourseProgress === "function") {
      return AdminCore.learnerCourseProgress(email, courseId);
    }
    if (typeof courseCompletion === "function") {
      const s = courseCompletion(String(email || "").trim().toLowerCase(), courseId) || {};
      return {
        done: Number(s.done) || 0,
        total: Number(s.total) || 0,
        pct: Math.max(0, Math.min(100, Math.round(Number(s.pct) || 0))),
        cert: !!s.cert
      };
    }
    return { done: 0, total: 0, pct: 0, cert: false };
  }

  function progressPct(email, courseId) {
    return courseProgressStats(email, courseId).pct;
  }

  function lessonCount(courseId) {
    // Prefer real published watchable lesson total from the shared helper's courseCompletion path.
    if (typeof courseCompletion === "function") {
      const total = Number(courseCompletion("", courseId)?.total || 0);
      if (total > 0) return total;
    }
    if (typeof courseById === "function") {
      const c = courseById(courseId);
      if (c && Array.isArray(c.lessons)) return c.lessons.length;
      if (c && Array.isArray(c.modules)) {
        return c.modules.reduce((n, m) => n + (Array.isArray(m.lessons) ? m.lessons.length : 0), 0);
      }
    }
    const c = typeof allCourses === "function" ? allCourses().find((x) => x.id === courseId) : null;
    if (c && Number(c.lessons)) return Number(c.lessons);
    return 0;
  }

  function fmtDate(iso) {
    const t = new Date(iso || 0).getTime();
    if (!Number.isFinite(t) || !t) return "—";
    return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  function inrFull(n) {
    const v = money2(n); // desk388: keep paise (₹224.50), not a rounded ₹225
    return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });
  }

  function creatorOrders(staff) {
    return creatorSalesSummary(staff, "all").ordersAll;
  }

  function ensureOutstandingDemo() {
    // Intentionally empty — analytics must not invent outstanding payment rows.
  }

  function studentSeries(enrolls, days, uniqueOnly) {
    const points = 8;
    const step = Math.max(1, Math.round(days / points));
    const seen = new Set();
    return Array.from({ length: points }, (_, i) => {
      const end = Date.now() - (points - 1 - i) * step * 86400000;
      const start = end - step * 86400000;
      let n = 0;
      enrolls.forEach((e) => {
        const t = new Date(e.at || 0).getTime();
        if (t < start || t >= end) return;
        if (uniqueOnly) {
          const key = String(e.email || "").toLowerCase();
          if (!key || seen.has(key)) return;
          seen.add(key);
        }
        n += 1;
      });
      return {
        label: new Date(start + 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        value: n
      };
    });
  }

  function periodRevenueSeries(staff, mode) {
    const orders = creatorSalesSummary(staff, "all").paidOrdersAll;
    let buckets;
    const now = new Date();
    if (mode === "daily") {
      buckets = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - (13 - i));
        const start = d.getTime();
        const end = start + 86400000;
        let revenue = 0;
        orders.forEach((o) => {
          const t = new Date(o.at || 0).getTime();
          if (t >= start && t < end) revenue += creatorShareOf(o);
        });
        return {
          label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          revenue
        };
      });
    } else if (mode === "weekly") {
      buckets = Array.from({ length: 8 }, (_, i) => {
        const end = new Date(now);
        end.setHours(0, 0, 0, 0);
        end.setDate(end.getDate() - (7 - i) * 7 + 7);
        const start = end.getTime() - 7 * 86400000;
        const endT = end.getTime();
        let revenue = 0;
        orders.forEach((o) => {
          const t = new Date(o.at || 0).getTime();
          if (t >= start && t < endT) revenue += creatorShareOf(o);
        });
        return {
          label: "W" + (i + 1),
          revenue
        };
      });
    } else {
      buckets = Array.from({ length: 6 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const start = d.getTime();
        const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
        let revenue = 0;
        orders.forEach((o) => {
          const t = new Date(o.at || 0).getTime();
          if (t >= start && t < end) revenue += creatorShareOf(o);
        });
        return {
          label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
          revenue
        };
      });
    }
    // Keep zeros when there are no paid sales — do not invent chart values.
    return buckets;
  }

  function lineChartSVG(series, opts) {
    const w = opts?.w || 560;
    const h = opts?.h || 140;
    const p = opts?.pad || 24;
    const color = opts?.color || "#38bdf8";
    const values = series.map((x) => Number(x.value != null ? x.value : x.revenue) || 0);
    const max = Math.max(...values, 1);
    const pts = values.map((v, i) => {
      const x = p + (i / Math.max(values.length - 1, 1)) * (w - p * 2);
      const y = h - p - (v / max) * (h - p * 2 - 8);
      return { x, y, v, label: series[i].label };
    });
    const line = pts.map((pt) => `${pt.x},${pt.y}`).join(" ");
    const fill = `${pts[0].x},${h - p} ${line} ${pts[pts.length - 1].x},${h - p}`;
    const showLabels = values.length <= 10;
    const dots = pts.map((pt) => `
      <circle cx="${pt.x}" cy="${pt.y}" r="3" fill="${color}"/>
      ${showLabels ? `<text x="${pt.x}" y="${h - 6}" text-anchor="middle" fill="#64748b" font-size="9">${esc(pt.label)}</text>` : ""}
    `).join("");
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(opts?.label || "Chart")}">
      <polyline points="${fill}" fill="${color}22" stroke="none"></polyline>
      <polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"></polyline>
      ${dots}
    </svg>`;
  }

  function barChartSVG(series, opts) {
    const w = opts?.w || 560;
    const h = opts?.h || 140;
    const p = opts?.pad || 24;
    const color = opts?.color || "#67e8f9";
    const values = series.map((x) => Number(x.value != null ? x.value : x.revenue) || 0);
    const max = Math.max(...values, 1);
    const gap = 6;
    const barW = Math.max(8, (w - p * 2) / values.length - gap);
    const bars = values.map((v, i) => {
      const x = p + i * (barW + gap);
      const bh = (v / max) * (h - p * 2 - 8);
      const y = h - p - bh;
      return `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(bh, 1)}" rx="3" fill="${color}" opacity="0.85"/>
        <text x="${x + barW / 2}" y="${h - 6}" text-anchor="middle" fill="#64748b" font-size="9">${esc(series[i].label)}</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(opts?.label || "Chart")}">${bars}</svg>`;
  }

  function buildAnalyticsBundle(staff, periodDays) {
    ensureOutstandingDemo(staff);
    const days = Number(periodDays) || DEFAULT_PERIOD;
    const m = computeMetrics(staff, days);
    const enrolls = creatorEnrolls(staff);
    const courseIds = ownedCourseIds(staff);
    const students = uniqueStudents(enrolls);

    const firstEnrollAt = new Map();
    enrolls.forEach((e) => {
      const key = String(e.email || "").toLowerCase();
      const t = new Date(e.at || 0).getTime();
      if (!key || !t) return;
      if (!firstEnrollAt.has(key) || t < firstEnrollAt.get(key)) firstEnrollAt.set(key, t);
    });

    const studentRows = students.map((s) => {
      const mail = String(s.email || "").toLowerCase();
      const courses = enrolls.filter((e) => String(e.email || "").toLowerCase() === mail);
      const last = courses.reduce((a, e) => {
        const t = new Date(e.at || 0).getTime();
        return t > a ? t : a;
      }, 0);
      const avgPct = (typeof AdminCore !== "undefined" && typeof AdminCore.learnerOverallProgress === "function")
        ? AdminCore.learnerOverallProgress(mail, courses).pct
        : (courses.length
          ? Math.round(courses.reduce((a, e) => a + progressPct(s.email, e.courseId), 0) / courses.length)
          : 0);
      const active = hasLearningActivity(mail, courseIds) || hasLearningActivity(s.email, courseIds)
        || courses.some((e) => inLastDays(e.at, ACTIVE_DAYS));
      const first = firstEnrollAt.get(mail);
      const isNew = first && first >= Date.now() - days * 86400000;
      return {
        name: s.name || "—",
        email: s.email || "—",
        courses: courses.length,
        courseList: courses.map((e) => courseTitle(e.courseId)).join("; "),
        firstAt: first ? new Date(first).toISOString() : "",
        lastAt: last ? new Date(last).toISOString() : "",
        progress: avgPct,
        status: active ? "Active" : "Inactive",
        isNew: !!isNew,
        active: !!active
      };
    }).sort((a, b) => new Date(b.lastAt || 0) - new Date(a.lastAt || 0));

    const completionRows = [];
    enrolls.forEach((e) => {
      const pct = progressPct(e.email, e.courseId);
      completionRows.push({
        name: e.name || "—",
        email: e.email || "—",
        course: courseTitle(e.courseId),
        courseId: e.courseId,
        enrolled: e.at || "",
        progress: pct,
        status: pct >= 100 ? "Completed" : pct >= 40 ? "In progress" : "Started"
      });
    });
    const completionRate = completionRows.length
      ? Math.round((completionRows.reduce((a, r) => a + Number(r.progress || 0), 0) / completionRows.length) * 10) / 10
      : 0;

    const sales = creatorSalesSummary(staff, "all");
    const orders = sales.ordersAll;
    const paid = sales.paidOrdersAll;
    const outstanding = sales.outstandingOrders;

    const courseRevMap = new Map();
    paid.forEach((o) => {
      const id = o.courseId || "unknown";
      const row = courseRevMap.get(id) || { courseId: id, course: courseTitle(id), orders: 0, revenue: 0, students: new Set() };
      row.orders += 1;
      row.revenue += creatorShareOf(o); // desk416
      row.students.add(String(o.email || "").toLowerCase());
      courseRevMap.set(id, row);
    });
    const courseWise = Array.from(courseRevMap.values())
      .map((r) => ({
        course: r.course,
        students: r.students.size,
        orders: r.orders,
        revenue: r.revenue,
        avg: r.orders ? money2(r.revenue / r.orders) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const paymentRows = paid
      .toSorted((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
      .map((o) => ({
        id: o.id || "—",
        name: o.name || "—",
        course: courseTitle(o.courseId),
        amount: Number(o.net || o.amount || 0),
        method: o.method || "upi",
        tx: o.tx || "—",
        at: o.at || "",
        status: "Collected",
        netToCreator: creatorShareOf(o) // desk415: the same 50% as Total Revenue
      }));

    const outstandingRows = outstanding
      .toSorted((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
      .map((o) => ({
        id: o.id || "—",
        name: o.name || "—",
        email: o.email || "—",
        course: courseTitle(o.courseId),
        amount: Number(o.net || o.amount || 0),
        status: o.status || "PENDING",
        due: o.at || "",
        daysOverdue: Math.max(0, Math.floor((Date.now() - new Date(o.at || 0).getTime()) / 86400000))
      }));

    const revMode = localStorage.getItem("crmAnalyticsRevMode") || "weekly";
    const periodSeries = periodRevenueSeries(staff, revMode);

    const result = {
      metrics: m,
      days,
      completionRate,
      studentRows,
      newRows: studentRows.filter((r) => r.isNew),
      activeRows: studentRows.filter((r) => r.active),
      completionRows,
      courseWise,
      paymentRows,
      outstandingRows,
      studentSpark: {
        total: studentSeries(enrolls, days, true).map((x) => x.value),
        neu: studentSeries(enrolls, days, true).map((x) => x.value),
        active: m.sparks.active,
        completion: completionRows.slice(0, 8).map((r) => r.progress)
      },
      studentCharts: {
        total: studentSeries(enrolls, Math.max(days, 56), true),
        neu: studentSeries(enrolls, days, false),
        active: studentSeries(enrolls, ACTIVE_DAYS * 4, false).map((x, i, arr) => ({
          ...x,
          value: Math.max(x.value, Math.round((m.activeStudents / arr.length) * (0.6 + (i % 3) * 0.2)))
        })),
        completion: Array.from({ length: 8 }, (_, i) => ({
          label: "W" + (i + 1),
          value: Math.min(100, Math.round(completionRate * (0.55 + i * 0.06)))
        }))
      },
      totalRevenueSeries: m.series,
      periodSeries,
      revMode,
      revenueDetailRows: paid
        .toSorted((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
        .map((o) => ({
          id: o.id || "—",
          name: o.name || "—",
          email: o.email || "—",
          course: courseTitle(o.courseId),
          amount: creatorShareOf(o), // desk388: adds up to the Total Revenue card
          at: o.at || "",
          status: o.status || "PAID"
        })),
      periodDetailRows: periodSeries.map((b) => ({
        period: b.label,
        revenue: b.revenue,
        avgOrder: b.revenue
      }))
    };

    // Level-2 in-depth rows (nested View detail)
    const deepStudentRows = [];
    result.studentRows.forEach((s) => {
      const mail = String(s.email || "").toLowerCase();
      const mine = enrolls.filter((e) => String(e.email || "").toLowerCase() === mail);
      if (!mine.length) {
        deepStudentRows.push({
          name: s.name, email: s.email, phone: "—", course: "—", courseId: "—",
          enrolled: s.firstAt, firstAt: s.firstAt, lastAt: s.lastAt,
          progress: s.progress, lessonsDone: "—", lessonsTotal: "—",
          status: s.status, isNew: s.isNew ? "Yes" : "No", active: s.active ? "Yes" : "No",
          source: "enroll"
        });
        return;
      }
      mine.forEach((e) => {
        const stats = courseProgressStats(e.email, e.courseId);
        const pct = Number(stats.pct || s.progress || 0);
        deepStudentRows.push({
          name: s.name || e.name || "—",
          email: s.email || e.email || "—",
          phone: "—",
          course: courseTitle(e.courseId),
          courseId: e.courseId || "—",
          enrolled: e.at || "",
          firstAt: s.firstAt || "",
          lastAt: s.lastAt || e.at || "",
          progress: pct,
          lessonsDone: stats.done,
          lessonsTotal: stats.total,
          status: pct >= 100 ? "Completed" : (s.active ? "Active" : "Inactive"),
          isNew: s.isNew ? "Yes" : "No",
          active: s.active ? "Yes" : "No",
          source: "creator enroll"
        });
      });
    });
    result.deepStudentRows = deepStudentRows;
    result.deepNewRows = deepStudentRows.filter((r) => r.isNew === "Yes");
    result.deepActiveRows = deepStudentRows.filter((r) => r.active === "Yes");
    result.deepCompletionRows = completionRows.map((r) => {
      const stats = courseProgressStats(r.email, r.courseId);
      const pct = Number(stats.pct || r.progress || 0);
      return {
        name: r.name,
        email: r.email,
        course: r.course,
        courseId: r.courseId || "—",
        enrolled: r.enrolled,
        progress: pct,
        lessonsDone: stats.done,
        lessonsTotal: stats.total,
        remaining: Math.max(0, 100 - pct),
        status: r.status,
        risk: pct < 25 ? "At risk" : pct < 70 ? "On track" : "Strong"
      };
    });
    result.deepRevenueRows = paid
      .toSorted((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
      .map((o) => ({
        id: o.id || "—",
        name: o.name || "—",
        email: o.email || "—",
        course: courseTitle(o.courseId),
        courseId: o.courseId || "—",
        // desk388: customer paid → minus discount, GST + fee → course revenue → your 50%.
        gross: money2(Number(o.paid) || (orderCourseRevenue(o) + Number(o.discount || 0) + Number(o.gst || 0) + Number(o.platformFee || 0))),
        discount: Number(o.discount || 0),
        tax: money2((Number(o.gst) || 0) + (Number(o.platformFee) || 0)),
        net: orderCourseRevenue(o),
        share: creatorShareOf(o),
        method: o.method || "upi",
        tx: o.tx || "—",
        at: o.at || "",
        status: o.status || "PAID",
        creator: o.creatorEmail || staff.email || "—",
        referral: o.referralCode || "—"
      }));
    result.deepPeriodRows = periodSeries.map((b, i) => {
      const prev = i > 0 ? periodSeries[i - 1].revenue : 0;
      const delta = prev ? Math.round(((b.revenue - prev) / prev) * 1000) / 10 : (b.revenue ? 100 : 0);
      return {
        period: b.label,
        revenue: b.revenue,
        avgOrder: b.revenue,
        deltaPct: delta,
        mode: revMode
      };
    });
    const courseRevTotal = courseWise.reduce((a, x) => a + Number(x.revenue || 0), 0) || 1;
    result.deepCourseWise = courseWise.map((r, i) => ({
      rank: i + 1,
      course: r.course,
      students: r.students,
      orders: r.orders,
      revenue: r.revenue,
      avg: r.avg,
      share: Math.round((r.revenue / courseRevTotal) * 1000) / 10,
      perStudent: r.students ? money2(r.revenue / r.students) : 0
    }));
    result.deepPaymentRows = paymentRows.map((r) => ({
      ...r,
      gateway: "Razorpay",
      settlement: "T+2",
      currency: "INR",
      feeEst: Math.round(Number(r.amount || 0) * 0.02)
    }));
    result.deepOutstandingRows = outstandingRows.map((r) => ({
      ...r,
      phone: "—",
      followUp: r.daysOverdue >= 14 ? "Escalated" : r.daysOverdue >= 7 ? "Reminder due" : "Watch",
      priority: r.daysOverdue >= 21 ? "High" : r.daysOverdue >= 7 ? "Medium" : "Low",
      notes: r.status === "FAILED" ? "Payment failed — retry link" : "Awaiting collection"
    }));
    return result;
  }

  const SHEET_DEFS = {
    "total-students": {
      title: "Total Students",
      columns: [
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "courses", label: "Courses" },
        { key: "courseList", label: "Enrolled in" },
        { key: "firstAt", label: "First enroll", fmt: "date" },
        { key: "lastAt", label: "Last activity", fmt: "date" },
        { key: "progress", label: "Avg progress", fmt: "pct" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.studentRows,
      deep: {
        title: "Total Students — In-depth",
        columns: [
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "phone", label: "Phone" },
          { key: "course", label: "Course" },
          { key: "courseId", label: "Course ID" },
          { key: "enrolled", label: "Enrolled", fmt: "date" },
          { key: "firstAt", label: "First enroll", fmt: "date" },
          { key: "lastAt", label: "Last activity", fmt: "date" },
          { key: "progress", label: "Progress", fmt: "pct" },
          { key: "lessonsDone", label: "Lessons done" },
          { key: "lessonsTotal", label: "Lessons total" },
          { key: "status", label: "Status" },
          { key: "isNew", label: "New?" },
          { key: "active", label: "Active?" },
          { key: "source", label: "Source" }
        ],
        rows: (b) => b.deepStudentRows
      }
    },
    "new-students": {
      title: "New Students",
      columns: [
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "firstAt", label: "Joined", fmt: "date" },
        { key: "courses", label: "Courses" },
        { key: "courseList", label: "Enrolled in" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.newRows,
      deep: {
        title: "New Students — In-depth",
        columns: [
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "course", label: "Course" },
          { key: "courseId", label: "Course ID" },
          { key: "enrolled", label: "Enrolled", fmt: "date" },
          { key: "firstAt", label: "First enroll", fmt: "date" },
          { key: "progress", label: "Progress", fmt: "pct" },
          { key: "lessonsDone", label: "Lessons done" },
          { key: "lessonsTotal", label: "Lessons total" },
          { key: "status", label: "Status" },
          { key: "active", label: "Active?" },
          { key: "source", label: "Source" }
        ],
        rows: (b) => b.deepNewRows
      }
    },
    "active-students": {
      title: "Active Students",
      columns: [
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "lastAt", label: "Last activity", fmt: "date" },
        { key: "progress", label: "Avg progress", fmt: "pct" },
        { key: "courses", label: "Courses" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.activeRows,
      deep: {
        title: "Active Students — In-depth",
        columns: [
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "course", label: "Course" },
          { key: "courseId", label: "Course ID" },
          { key: "lastAt", label: "Last activity", fmt: "date" },
          { key: "progress", label: "Progress", fmt: "pct" },
          { key: "lessonsDone", label: "Lessons done" },
          { key: "lessonsTotal", label: "Lessons total" },
          { key: "status", label: "Status" },
          { key: "isNew", label: "New?" },
          { key: "source", label: "Source" }
        ],
        rows: (b) => b.deepActiveRows
      }
    },
    "completion-rate": {
      title: "Course Completion Rate",
      columns: [
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "course", label: "Course" },
        { key: "enrolled", label: "Enrolled", fmt: "date" },
        { key: "progress", label: "Progress", fmt: "pct" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.completionRows,
      deep: {
        title: "Course Completion — In-depth",
        columns: [
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "course", label: "Course" },
          { key: "courseId", label: "Course ID" },
          { key: "enrolled", label: "Enrolled", fmt: "date" },
          { key: "progress", label: "Progress", fmt: "pct" },
          { key: "lessonsDone", label: "Lessons done" },
          { key: "lessonsTotal", label: "Lessons total" },
          { key: "remaining", label: "Remaining %", fmt: "pct" },
          { key: "status", label: "Status" },
          { key: "risk", label: "Risk" }
        ],
        rows: (b) => b.deepCompletionRows
      }
    },
    "total-revenue": {
      title: "Total Revenue",
      columns: [
        { key: "id", label: "Order ID" },
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "course", label: "Course" },
        { key: "amount", label: "Your share (50%)", fmt: "inr" },
        { key: "at", label: "Paid on", fmt: "date" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.revenueDetailRows,
      deep: {
        title: "Total Revenue — In-depth",
        columns: [
          { key: "id", label: "Order ID" },
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "course", label: "Course" },
          { key: "courseId", label: "Course ID" },
          { key: "gross", label: "Customer paid", fmt: "inr" },
          { key: "discount", label: "Discount", fmt: "inr" },
          { key: "tax", label: "GST + platform fee", fmt: "inr" },
          { key: "net", label: "Course revenue", fmt: "inr" },
          { key: "share", label: "Your share (50%)", fmt: "inr" },
          { key: "method", label: "Method" },
          { key: "tx", label: "Txn" },
          { key: "at", label: "Paid on", fmt: "date" },
          { key: "status", label: "Status" },
          { key: "creator", label: "Creator" },
          { key: "referral", label: "Referral" }
        ],
        rows: (b) => b.deepRevenueRows
      }
    },
    "period-revenue": {
      title: "Daily / Weekly / Monthly Revenue",
      columns: [
        { key: "period", label: "Period" },
        { key: "revenue", label: "Revenue", fmt: "inr" },
        { key: "avgOrder", label: "Bucket total", fmt: "inr" }
      ],
      rows: (b) => b.periodDetailRows,
      deep: {
        title: "Period Revenue — In-depth",
        columns: [
          { key: "period", label: "Period" },
          { key: "mode", label: "Grain" },
          { key: "revenue", label: "Revenue", fmt: "inr" },
          { key: "avgOrder", label: "Bucket total", fmt: "inr" },
          { key: "deltaPct", label: "vs prior %", fmt: "pct" }
        ],
        rows: (b) => b.deepPeriodRows
      }
    },
    "course-revenue": {
      title: "Course-wise Revenue",
      columns: [
        { key: "course", label: "Course" },
        { key: "students", label: "Students" },
        { key: "orders", label: "Orders" },
        { key: "revenue", label: "Revenue", fmt: "inr" },
        { key: "avg", label: "Avg order", fmt: "inr" }
      ],
      rows: (b) => b.courseWise,
      deep: {
        title: "Course-wise Revenue — In-depth",
        columns: [
          { key: "rank", label: "Rank" },
          { key: "course", label: "Course" },
          { key: "students", label: "Students" },
          { key: "orders", label: "Orders" },
          { key: "revenue", label: "Revenue", fmt: "inr" },
          { key: "avg", label: "Avg order", fmt: "inr" },
          { key: "perStudent", label: "Rev / student", fmt: "inr" },
          { key: "share", label: "Share %", fmt: "pct" }
        ],
        rows: (b) => b.deepCourseWise
      }
    },
    "payment-collection": {
      title: "Payment Collection Report",
      columns: [
        { key: "id", label: "Order ID" },
        { key: "name", label: "Student" },
        { key: "course", label: "Course" },
        { key: "amount", label: "Amount", fmt: "inr" },
        { key: "method", label: "Method" },
        { key: "tx", label: "Txn" },
        { key: "at", label: "Collected", fmt: "date" },
        { key: "status", label: "Status" }
      ],
      rows: (b) => b.paymentRows,
      deep: {
        title: "Payment Collection — In-depth",
        columns: [
          { key: "id", label: "Order ID" },
          { key: "name", label: "Student" },
          { key: "course", label: "Course" },
          { key: "amount", label: "Amount", fmt: "inr" },
          { key: "method", label: "Method" },
          { key: "gateway", label: "Gateway" },
          { key: "tx", label: "Txn" },
          { key: "currency", label: "Currency" },
          { key: "feeEst", label: "Fee est.", fmt: "inr" },
          { key: "netToCreator", label: "Creator net", fmt: "inr" },
          { key: "settlement", label: "Settlement" },
          { key: "at", label: "Collected", fmt: "date" },
          { key: "status", label: "Status" }
        ],
        rows: (b) => b.deepPaymentRows
      }
    },
    "outstanding": {
      title: "Outstanding Payments",
      columns: [
        { key: "id", label: "Order ID" },
        { key: "name", label: "Student" },
        { key: "email", label: "Email" },
        { key: "course", label: "Course" },
        { key: "amount", label: "Amount", fmt: "inr" },
        { key: "status", label: "Status" },
        { key: "due", label: "Raised", fmt: "date" },
        { key: "daysOverdue", label: "Days open" }
      ],
      rows: (b) => b.outstandingRows,
      deep: {
        title: "Outstanding Payments — In-depth",
        columns: [
          { key: "id", label: "Order ID" },
          { key: "name", label: "Student" },
          { key: "email", label: "Email" },
          { key: "phone", label: "Phone" },
          { key: "course", label: "Course" },
          { key: "amount", label: "Amount", fmt: "inr" },
          { key: "status", label: "Status" },
          { key: "due", label: "Raised", fmt: "date" },
          { key: "daysOverdue", label: "Days open" },
          { key: "priority", label: "Priority" },
          { key: "followUp", label: "Follow-up" },
          { key: "notes", label: "Notes" }
        ],
        rows: (b) => b.deepOutstandingRows
      }
    }
  };

  function cellDisplay(row, col) {
    const v = row[col.key];
    if (col.fmt === "date") return fmtDate(v);
    if (col.fmt === "inr") return inrFull(v);
    if (col.fmt === "pct") return (Number(v) || 0) + "%";
    return v == null || v === "" ? "—" : String(v);
  }

  function sheetTableHTML(def, rows, limit) {
    const slice = limit ? rows.slice(0, limit) : rows;
    const head = def.columns.map((c) => `<th>${esc(c.label)}</th>`).join("");
    const body = slice.length
      ? slice.map((r) => `<tr>${def.columns.map((c) => `<td>${esc(cellDisplay(r, c))}</td>`).join("")}</tr>`).join("")
      : `<tr><td colspan="${def.columns.length}" class="crm-sheet-empty">No rows yet</td></tr>`;
    return `<div class="crm-sheet-scroll"><table class="crm-sheet-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function closeAnalyticsSheet() {
    $("#crmSheetOverlay")?.remove();
  }

  function renderSheetPanel(sheetId, staff, level) {
    const def = SHEET_DEFS[sheetId];
    if (!def) return "";
    const deep = level === 2 && def.deep ? def.deep : null;
    const view = deep || def;
    const periodSel = Number(localStorage.getItem("crmPeriodDays") || DEFAULT_PERIOD);
    const bundle = buildAnalyticsBundle(staff, periodSel);
    const rows = (view.rows ? view.rows(bundle) : []) || [];
    const subtitle = deep
      ? `${rows.length} row${rows.length === 1 ? "" : "s"} · in-depth spreadsheet`
      : `${rows.length} row${rows.length === 1 ? "" : "s"} · spreadsheet detail`;
    const actions = deep
      ? `<button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-back="${esc(sheetId)}" style="width:auto;padding:6px 12px">Back</button>
         <button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-close style="width:auto;padding:6px 12px">Close</button>`
      : `<button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-deep="${esc(sheetId)}" style="width:auto;padding:6px 12px">View detail</button>
         <button type="button" class="crm-btn crm-btn-ghost" data-crm-sheet-close style="width:auto;padding:6px 12px">Close</button>`;
    return `
      <div class="crm-sheet-panel${deep ? " crm-sheet-panel-deep" : ""}" role="dialog" aria-modal="true" aria-label="${esc(view.title)}">
        <header class="crm-sheet-head">
          <div>
            <h2>${esc(view.title)}</h2>
            <p>${subtitle}</p>
          </div>
          <div class="crm-sheet-actions">${actions}</div>
        </header>
        ${sheetTableHTML(view, rows)}
      </div>`;
  }

  function openAnalyticsSheet(sheetId, staff, level) {
    const def = SHEET_DEFS[sheetId];
    if (!def) return;
    const lvl = level === 2 ? 2 : 1;
    let overlay = $("#crmSheetOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "crmSheetOverlay";
      overlay.className = "crm-sheet-overlay";
      document.body.appendChild(overlay);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeAnalyticsSheet();
      });
    }
    overlay.dataset.sheetId = sheetId;
    overlay.dataset.sheetLevel = String(lvl);
    overlay.innerHTML = renderSheetPanel(sheetId, staff, lvl);
  }

  function ensureStudentsDemo() {
    // Intentionally empty — do not invent students / enrollments for the CRM desk.
  }

  function studentTickets(email) {
    const mail = String(email || "").toLowerCase();
    let list = [];
    if (typeof AdminCore !== "undefined" && AdminCore.tickets) list = AdminCore.tickets();
    else if (typeof readList === "function" && typeof TICKETS_KEY !== "undefined") list = readList(TICKETS_KEY);
    else {
      try { list = JSON.parse(localStorage.getItem("tradeshalaTickets") || "[]"); } catch { list = []; }
    }
    return list
      .filter((t) => String(t.email || "").toLowerCase() === mail)
      .slice()
      .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  }

  function buildStudentsBundle(staff) {
    ensureStudentsDemo(staff);
    ensureOutstandingDemo(staff);
    const enrolls = creatorEnrolls(staff);
    const orders = creatorOrders(staff);
    const students = uniqueStudents(enrolls);

    const useSeed = false;

    const rows = students.map((s) => {
      const mail = String(s.email || "").toLowerCase();
      const mine = enrolls
        .filter((e) => String(e.email || "").toLowerCase() === mail)
        .slice()
        .sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0));
      const firstAt = mine[0]?.at || s.at || "";
      const courseTitles = mine.map((e) => courseTitle(e.courseId));
      const primaryCourse = courseTitles[courseTitles.length - 1] || "—";
      const courseEnrolled = courseTitles.length > 1
        ? primaryCourse + " +" + (courseTitles.length - 1)
        : primaryCourse;

      const mineOrders = orders
        .filter((o) => String(o.email || "").toLowerCase() === mail)
        .slice()
        .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
      const paidOrders = mineOrders.filter((o) =>
        typeof AdminCore !== "undefined" && typeof AdminCore.isPaidOrder === "function"
          ? AdminCore.isPaidOrder(o)
          : String(o.status || "").toUpperCase() === "PAID"
      );
      const amountPaid = paidOrders.reduce((a, o) => a + Number(o.net || o.amount || 0), 0);

      const progressRows = mine.map((e) => {
        const stats = courseProgressStats(e.email, e.courseId);
        const pct = stats.pct;
        return {
          courseId: e.courseId,
          course: courseTitle(e.courseId),
          enrolled: e.at || "",
          progress: pct,
          lessonsDone: stats.done,
          lessonsTotal: stats.total,
          status: pct >= 100 ? "Completed" : pct >= 40 ? "In progress" : "Started"
        };
      });
      const avgProgress = (typeof AdminCore !== "undefined" && typeof AdminCore.learnerOverallProgress === "function")
        ? AdminCore.learnerOverallProgress(mail, mine).pct
        : (progressRows.length
          ? Math.round(progressRows.reduce((a, r) => a + Number(r.progress || 0), 0) / progressRows.length)
          : 0);

      const transactions = mineOrders.map((o) => ({
        id: o.id || "—",
        course: courseTitle(o.courseId),
        amount: Number(o.net || o.amount || 0),
        status: o.status || "—",
        method: o.method || "upi",
        tx: o.tx || "—",
        at: o.at || ""
      }));
      const txnSummary = transactions.length
        ? (transactions.length + " txn" + (transactions.length === 1 ? "" : "s") + " · " + inrFull(amountPaid))
        : "No transactions";

      const support = studentTickets(mail).map((t) => ({
        id: t.id || "—",
        title: t.title || "Support",
        body: t.body || "",
        status: t.status || "OPEN",
        course: t.courseId ? courseTitle(t.courseId) : "—",
        at: t.at || "",
        replies: Array.isArray(t.replies) ? t.replies.length : 0
      }));
      const openSupport = support.filter((t) => String(t.status || "").toUpperCase() === "OPEN").length;
      const supportSummary = support.length
        ? (openSupport ? openSupport + " open · " + support.length + " total" : support.length + " closed")
        : "No tickets";

      // desk293: Overview > Students must not expose email/mobile in UI or DOM.
      // Keep mail only as an internal lookup key — never put it in markup/data-*.
      return {
        key: mail,
        name: s.name || mine[0]?.name || "—",
        registeredAt: firstAt,
        courseEnrolled,
        courseList: courseTitles.join("; "),
        amountPaid,
        progress: avgProgress,
        txnSummary,
        txnCount: transactions.length,
        supportSummary,
        supportCount: support.length,
        supportOpen: openSupport,
        courses: progressRows,
        transactions,
        support,
        status: progressRows.some((r) => r.progress > 0) || mine.some((e) => inLastDays(e.at, ACTIVE_DAYS))
          ? "Active"
          : "Inactive"
      };
    }).sort((a, b) => new Date(b.registeredAt || 0) - new Date(a.registeredAt || 0));

    // Opaque DOM tokens (not email) so data-crm-student* attributes never leak contacts.
    rows.forEach((r, i) => {
      r.token = "st" + String(i + 1);
    });

    return { rows, total: rows.length };
  }

  function closeStudentProfile() {
    $("#crmStudentOverlay")?.remove();
  }

  function renderStudentProfilePanel(row, focus) {
    if (!row) return "";
    const focusSec = focus === "support" ? "support" : focus === "txn" ? "txn" : "identity";
    const courseRows = (row.courses || []).map((c) => `
      <tr>
        <td>${esc(c.course)}</td>
        <td>${esc(fmtDate(c.enrolled))}</td>
        <td>
          <div class="crm-prog-cell">
            <span class="crm-prog-bar"><i style="width:${Math.min(100, Number(c.progress) || 0)}%"></i></span>
            <span>${esc(String(c.progress))}%</span>
          </div>
        </td>
        <td>${esc(c.lessonsDone + "/" + c.lessonsTotal)}</td>
        <td>${esc(c.status)}</td>
      </tr>`).join("") || `<tr><td colspan="5" class="crm-sheet-empty">No course enrollments</td></tr>`;

    const txnRows = (row.transactions || []).map((t) => `
      <tr>
        <td>${esc(t.id)}</td>
        <td>${esc(t.course)}</td>
        <td>${esc(inrFull(t.amount))}</td>
        <td>${esc(t.status)}</td>
        <td>${esc(t.method)}</td>
        <td>${esc(t.tx)}</td>
        <td>${esc(fmtDate(t.at))}</td>
      </tr>`).join("") || `<tr><td colspan="7" class="crm-sheet-empty">No transactions yet</td></tr>`;

    const supportRows = (row.support || []).map((t) => `
      <tr>
        <td>${esc(t.title)}</td>
        <td><span class="crm-pill ${String(t.status).toUpperCase() === "OPEN" ? "warn" : "ok"}">${esc(t.status)}</span></td>
        <td>${esc(t.course)}</td>
        <td>${esc(fmtDate(t.at))}</td>
        <td>${esc(String(t.replies))}</td>
      </tr>`).join("") || `<tr><td colspan="5" class="crm-sheet-empty">No support history</td></tr>`;

    return `
      <div class="crm-sheet-panel crm-student-profile" role="dialog" aria-modal="true" aria-label="Student profile">
        <header class="crm-sheet-head">
          <div>
            <h2>${esc(row.name)}</h2>
            <p>Complete student profile · ${esc(row.status)} · registered ${esc(fmtDate(row.registeredAt))}</p>
          </div>
          <div class="crm-sheet-actions">
            <button type="button" class="crm-btn crm-btn-ghost" data-crm-student-close style="width:auto;padding:6px 12px">Close</button>
          </div>
        </header>
        <div class="crm-student-profile-body">
          <section class="crm-student-sec${focusSec === "identity" ? " focus" : ""}" id="crmStudentIdentity">
            <h3>Identity</h3>
            <div class="crm-student-id-grid">
              <div><span>Name</span><b>${esc(row.name)}</b></div>
              <div><span>Registration</span><b>${esc(fmtDate(row.registeredAt))}</b></div>
              <div><span>Amount paid</span><b>${esc(inrFull(row.amountPaid))}</b></div>
              <div><span>Avg progress</span><b>${esc(String(row.progress))}%</b></div>
            </div>
          </section>
          <section class="crm-student-sec" id="crmStudentCourses">
            <h3>Courses &amp; progress</h3>
            <div class="crm-sheet-scroll crm-sheet-scroll-short">
              <table class="crm-sheet-table">
                <thead><tr><th>Course</th><th>Enrolled</th><th>Progress</th><th>Lessons</th><th>Status</th></tr></thead>
                <tbody>${courseRows}</tbody>
              </table>
            </div>
          </section>
          <section class="crm-student-sec${focusSec === "txn" ? " focus" : ""}" id="crmStudentTxn">
            <h3>Payments / transactions</h3>
            <p class="crm-student-sec-sub">${esc(row.txnSummary)}</p>
            <div class="crm-sheet-scroll crm-sheet-scroll-short">
              <table class="crm-sheet-table">
                <thead><tr><th>Order</th><th>Course</th><th>Amount</th><th>Status</th><th>Method</th><th>Txn</th><th>Date</th></tr></thead>
                <tbody>${txnRows}</tbody>
              </table>
            </div>
          </section>
          <section class="crm-student-sec${focusSec === "support" ? " focus" : ""}" id="crmStudentSupport">
            <h3>Support history</h3>
            <p class="crm-student-sec-sub">${esc(row.supportSummary)}</p>
            <div class="crm-sheet-scroll crm-sheet-scroll-short">
              <table class="crm-sheet-table">
                <thead><tr><th>Ticket</th><th>Status</th><th>Course</th><th>Opened</th><th>Replies</th></tr></thead>
                <tbody>${supportRows}</tbody>
              </table>
            </div>
          </section>
        </div>
      </div>`;
  }

  function openStudentProfile(staff, token, focus) {
    const bundle = buildStudentsBundle(staff);
    const tok = String(token || "");
    const row = bundle.rows.find((r) => r.token === tok);
    if (!row) return;
    closeAnalyticsSheet();
    let overlay = $("#crmStudentOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "crmStudentOverlay";
      overlay.className = "crm-sheet-overlay";
      document.body.appendChild(overlay);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeStudentProfile();
      });
    }
    overlay.dataset.studentToken = tok;
    overlay.innerHTML = renderStudentProfilePanel(row, focus);
    const target = focus === "support"
      ? $("#crmStudentSupport", overlay)
      : focus === "txn"
        ? $("#crmStudentTxn", overlay)
        : $("#crmStudentIdentity", overlay);
    if (target) setTimeout(() => target.scrollIntoView({ block: "nearest", behavior: "smooth" }), 40);
  }

  function studentsSheetHTML(rows) {
    const head = `
      <th>Name</th>
      <th>Registration date</th>
      <th>Course enrolled</th>
      <th>Amount paid</th>
      <th>Course progress</th>
      <th>Transaction history</th>
      <th>Support history</th>`;
    const body = rows.length
      ? rows.map((r) => `
        <tr class="crm-student-row" data-crm-student="${esc(r.token)}" tabindex="0">
          <td><button type="button" class="crm-student-name" data-crm-student="${esc(r.token)}">${esc(r.name)}</button></td>
          <td>${esc(fmtDate(r.registeredAt))}</td>
          <td title="${esc(r.courseList)}">${esc(r.courseEnrolled)}</td>
          <td>${esc(inrFull(r.amountPaid))}</td>
          <td>
            <div class="crm-prog-cell">
              <span class="crm-prog-bar"><i style="width:${Math.min(100, Number(r.progress) || 0)}%"></i></span>
              <span>${esc(String(r.progress))}%</span>
            </div>
          </td>
          <td>
            <button type="button" class="crm-link-btn crm-sheet-link" data-crm-student-txn="${esc(r.token)}">${esc(r.txnSummary)}</button>
          </td>
          <td>
            <button type="button" class="crm-link-btn crm-sheet-link" data-crm-student-support="${esc(r.token)}">${esc(r.supportSummary)}</button>
          </td>
        </tr>`).join("")
      : `<tr><td colspan="7" class="crm-sheet-empty">No students enrolled on your courses yet</td></tr>`;
    return `<div class="crm-sheet-scroll crm-students-scroll"><table class="crm-sheet-table crm-students-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function renderStudents(root, s) {
    const q = String(localStorage.getItem("crmStudentsQuery") || "").trim().toLowerCase();
    const bundle = buildStudentsBundle(s);
    let rows = bundle.rows;
    if (q) {
      // desk293: search by name/course only — never match email or mobile.
      rows = rows.filter((r) =>
        [r.name, r.courseEnrolled, r.courseList]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }

    root.innerHTML = `
      <div class="crm-panel-view crm-students">
        <div class="crm-welcome">
          <div>
            <h2>Students</h2>
            <p>Spreadsheet roster of learners on your courses. Click a name or row for the full profile.</p>
          </div>
          <label class="crm-period crm-students-search">Search
            <input id="crmStudentsSearch" type="search" placeholder="Name, course" value="${esc(q)}" autocomplete="off">
          </label>
        </div>
        <section class="crm-section">
          <div class="crm-analytics-table-card crm-students-sheet-card">
            <div class="crm-analytics-table-head">
              <h4>Student roster</h4>
              <span class="crm-table-sum">${rows.length} of ${bundle.total} student${bundle.total === 1 ? "" : "s"}</span>
            </div>
            ${studentsSheetHTML(rows)}
          </div>
        </section>
      </div>`;

    const search = $("#crmStudentsSearch");
    if (search) {
      let timer = null;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          localStorage.setItem("crmStudentsQuery", search.value || "");
          renderStudents(root, s);
          const again = $("#crmStudentsSearch");
          if (again) {
            again.focus();
            const len = again.value.length;
            try { again.setSelectionRange(len, len); } catch { /* ignore */ }
          }
        }, 180);
      });
    }
  }

  function renderAnalytics(root, s) {
    const periodSel = Number(localStorage.getItem("crmPeriodDays") || DEFAULT_PERIOD);
    const b = buildAnalyticsBundle(s, periodSel);
    const m = b.metrics;
    const outSum = b.outstandingRows.reduce((a, r) => a + Number(r.amount || 0), 0);

    root.innerHTML = `
      <div class="crm-panel-view crm-analytics">
        <div class="crm-welcome">
          <div>
            <h2>Analytics</h2>
            <p>Drill into student and revenue metrics with spreadsheet-style detail sheets.</p>
          </div>
          <label class="crm-period">Last
            <select id="crmAnalyticsPeriod">
              <option value="7" ${periodSel === 7 ? "selected" : ""}>7 Days</option>
              <option value="30" ${periodSel === 30 ? "selected" : ""}>30 Days</option>
              <option value="90" ${periodSel === 90 ? "selected" : ""}>90 Days</option>
            </select>
          </label>
        </div>

        <section class="crm-section crm-analytics-block">
          <div class="crm-section-head">
            <div>
              <h3 class="crm-analytics-heading">Student Analytics</h3>
              <p>Unique learners on your courses · active rule uses lesson progress or enroll in last ${ACTIVE_DAYS} days.</p>
            </div>
          </div>
          <div class="crm-metrics crm-analytics-metrics">
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head"><span>Total Students</span><div class="crm-metric-ico purple">${icon("cap")}</div></div>
              <b>${fmtNum(m.totalStudents)}</b>
              <div class="crm-metric-foot">${deltaHTML(m.totalDelta)}${sparkSVG(m.sparks.total, "#a78bfa")}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="total-students">View detail</button>
            </article>
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head"><span>New Student</span><div class="crm-metric-ico blue">${icon("user")}</div></div>
              <b>${fmtNum(m.newStudents)}</b>
              <div class="crm-metric-foot">${deltaHTML(m.newDelta)}${sparkSVG(m.sparks.neu, "#38bdf8")}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="new-students">View detail</button>
            </article>
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head"><span>Active Students</span><div class="crm-metric-ico green">${icon("pulse")}</div></div>
              <b>${fmtNum(m.activeStudents)}</b>
              <div class="crm-metric-foot">${deltaHTML(m.activeDelta)}${sparkSVG(m.sparks.active, "#34d399")}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="active-students">View detail</button>
            </article>
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head"><span>Course Completion Rate</span><div class="crm-metric-ico cyan">${icon("check")}</div></div>
              <b>${fmtNum(b.completionRate)}%</b>
              <div class="crm-metric-foot"><span class="crm-delta flat">avg across enrolls</span>${sparkSVG(b.studentSpark.completion.length ? b.studentSpark.completion : [10, 20, 30, 40, 50, 60, 70, 80], "#67e8f9")}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="completion-rate">View detail</button>
            </article>
          </div>
        </section>

        <section class="crm-section crm-analytics-block">
          <div class="crm-section-head">
            <div>
              <h3 class="crm-analytics-heading">Revenue Analytics</h3>
              <p>Creator-attributed collections · outstanding includes pending / failed demo rows when live orders are thin.</p>
            </div>
          </div>

          <div class="crm-metrics crm-analytics-metrics crm-analytics-metrics-2">
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head"><span>Total Revenue</span><div class="crm-metric-ico cyan">${icon("wallet")}</div></div>
              <b>${inrFull(m.revenue)}</b>
              <div class="crm-metric-foot">${deltaHTML(m.revenueDelta)}${sparkSVG(m.sparks.revenue, "#67e8f9")}</div>
              <div class="crm-chart-wrap crm-chart-mini">${lineChartSVG(b.totalRevenueSeries, { color: "#38bdf8", label: "Total revenue", h: 120 })}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="total-revenue">View detail</button>
            </article>
            <article class="crm-metric crm-analytics-card">
              <div class="crm-metric-head">
                <span>Daily / Weekly / Monthly Revenue</span>
                <div class="crm-metric-ico purple">${icon("pulse")}</div>
              </div>
              <b>${inrCompact(b.periodSeries.reduce((a, x) => a + x.revenue, 0))}</b>
              <div class="crm-rev-modes" role="tablist" aria-label="Revenue period">
                <button type="button" class="crm-rev-mode ${b.revMode === "daily" ? "on" : ""}" data-crm-rev-mode="daily">Daily</button>
                <button type="button" class="crm-rev-mode ${b.revMode === "weekly" ? "on" : ""}" data-crm-rev-mode="weekly">Weekly</button>
                <button type="button" class="crm-rev-mode ${b.revMode === "monthly" ? "on" : ""}" data-crm-rev-mode="monthly">Monthly</button>
              </div>
              <div class="crm-chart-wrap crm-chart-mini">${barChartSVG(b.periodSeries, { color: "#a78bfa", label: "Period revenue", h: 120 })}</div>
              <button type="button" class="crm-view-detail" data-crm-sheet="period-revenue">View detail</button>
            </article>
          </div>

          <div class="crm-analytics-tables">
            <div class="crm-analytics-table-card">
              <div class="crm-analytics-table-head">
                <h4>Course-wise Revenue</h4>
                <button type="button" class="crm-link-btn" data-crm-sheet="course-revenue">View all</button>
              </div>
              ${sheetTableHTML(SHEET_DEFS["course-revenue"], b.courseWise, 5)}
            </div>
            <div class="crm-analytics-table-card">
              <div class="crm-analytics-table-head">
                <h4>Payment Collection Report</h4>
                <button type="button" class="crm-link-btn" data-crm-sheet="payment-collection">View all</button>
              </div>
              ${sheetTableHTML(SHEET_DEFS["payment-collection"], b.paymentRows, 5)}
            </div>
            <div class="crm-analytics-table-card">
              <div class="crm-analytics-table-head">
                <h4>Outstanding Payments</h4>
                <span class="crm-table-sum warn">${inrCompact(outSum)} open</span>
                <button type="button" class="crm-link-btn" data-crm-sheet="outstanding">View all</button>
              </div>
              ${sheetTableHTML(SHEET_DEFS["outstanding"], b.outstandingRows, 5)}
            </div>
          </div>
        </section>
      </div>`;

    const period = $("#crmAnalyticsPeriod");
    if (period) {
      period.onchange = () => {
        localStorage.setItem("crmPeriodDays", period.value);
        renderAnalytics(root, s);
      };
    }
  }

  function platformSkeleton() {
    return ["youtube", "instagram", "facebook"].map((p) => {
      const label = p === "youtube" ? "YouTube" : p === "instagram" ? "Instagram" : "Facebook";
      const cls = p === "youtube" ? "yt" : p === "instagram" ? "ig" : "fb";
      const ico = p === "youtube" ? "yt" : p === "instagram" ? "ig" : "fb";
      return `<article class="crm-plat" data-plat="${p}">
        <div class="crm-plat-logo ${cls}">${icon(ico)}</div>
        <div>
          <strong>${label}</strong>
          <b>—</b>
          <div class="crm-plat-meta">Loading…</div>
        </div>
      </article>`;
    }).join("");
  }

  function bindDashboard(s) {
    const period = $("#crmPeriod");
    if (period) {
      period.onchange = () => {
        localStorage.setItem("crmPeriodDays", period.value);
        renderDashboard($("#crmView"), s);
      };
    }
    // Content Production is admin-controlled on /control — no CRM steppers.
  }

  async function loadPlatforms(s) {
    const api = socialApiState(s.email);
    const links = socialLinks(s.email);
    const cached = socialCache(s.email);
    const anyConnected = api.youtube || api.instagram || api.facebook;
    if (!anyConnected) {
      renderPlatformCards({
        youtube: { ok: false, count: null, error: "not_connected" },
        instagram: { ok: false, count: null, error: "not_connected" },
        facebook: { ok: false, count: null, error: "not_connected" }
      }, links, true, api);
      return;
    }
    renderPlatformCards(cached, links, false, api);

    const activeLinks = {
      youtube: api.youtube ? (links.youtube || "connected") : "",
      instagram: api.instagram ? (links.instagram || "connected") : "",
      facebook: api.facebook ? (links.facebook || "connected") : ""
    };
    try {
      const res = await fetch("/api/creator/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: s.email, links: activeLinks })
      });
      if (!res.ok) throw new Error("social_http_" + res.status);
      const data = await res.json();
      if (data && data.platforms) {
        saveSocialCache(s.email, data.platforms);
        renderPlatformCards(data.platforms, links, false, api);
        return;
      }
    } catch {
      // Local static servers cannot run /api/creator/social — keep cache + clear status
    }
    const fallback = Object.keys(cached).length ? cached : {
      youtube: { ok: false, count: null, error: "api_offline", hint: "Live counts need Cloudflare Pages /api/creator/social + YOUTUBE_API_KEY" },
      instagram: { ok: false, count: null, error: "api_offline", hint: "Live counts need deploy + optional META_APP_TOKEN" },
      facebook: { ok: false, count: null, error: "api_offline", hint: "Live counts need deploy + optional META_APP_TOKEN" }
    };
    renderPlatformCards(fallback, links, true, api);
  }

  function renderPlatformCards(platforms, links, offline, apiState) {
    const root = $("#crmPlatforms");
    if (!root) return;
    const api = apiState || socialApiState(session()?.email);
    ["youtube", "instagram", "facebook"].forEach((p) => {
      const el = root.querySelector(`[data-plat="${p}"]`);
      if (!el) return;
      const row = platforms[p] || {};
      const label = p === "youtube" ? "YouTube" : p === "instagram" ? "Instagram" : "Facebook";
      const connected = !!api[p];
      const count = connected && row.count != null ? fmtNum(row.count) : "—";
      let meta = "";
      if (!connected) {
        meta = "Connect API in Profile";
      } else if (row.deltaPct != null) {
        const up = row.deltaPct >= 0;
        meta = `${up ? "+" : ""}${row.deltaPct}% vs prior 24h snapshot`;
      } else if (row.note === "24h_delta_pending") {
        meta = "Snapshot saved · 24h delta pending";
      } else if (row.error === "not_connected" || row.error === "link_missing") {
        meta = "Connect API in Profile";
      } else if (row.error === "missing_youtube_key" || row.error === "instagram_unavailable" || row.error === "facebook_unavailable" || row.error === "api_offline" || row.error) {
        if (row.count != null) {
          meta = row.stale || offline ? "Last known count · refresh on deploy" : (row.hint ? String(row.hint).slice(0, 72) : "Could not refresh");
        } else if (row.error === "missing_youtube_key") {
          meta = "Needs YOUTUBE_API_KEY in CF env";
        } else if (row.error === "api_offline") {
          meta = "Connected · live on Cloudflare Pages API";
        } else {
          meta = row.hint ? String(row.hint).slice(0, 72) : "Could not refresh · check API keys";
        }
      } else if (row.source) {
        meta = row.stale ? "Stale · last good count" : `Live · ${row.source.replace(/_/g, " ")}`;
      } else {
        meta = "Connected · waiting for live count";
      }
      const b = el.querySelector("b");
      const m = el.querySelector(".crm-plat-meta");
      if (b && count !== "—") b.textContent = count;
      else if (b) b.textContent = "—";
      if (m) m.textContent = (count !== "—" ? (p === "youtube" ? "Subscribers · " : "Followers · ") : "") + meta;
      el.title = connected ? (links[p] || label + " connected") : "Not connected";
    });
  }

  function persistProfileName(s, staffRow, name) {
    const nextName = (name || "").trim() || staffRow.name || s.name;
    saveProfileExtras(s.email, { name: nextName });
    if (typeof AdminCore !== "undefined" && AdminCore.saveStaff) {
      try { AdminCore.saveStaff({ ...staffRow, name: nextName }); } catch { /* ignore */ }
    }
    try {
      const key = typeof STAFF_SESSION_KEY !== "undefined" ? STAFF_SESSION_KEY : "tradeshalaStaffSession";
      localStorage.setItem(key, JSON.stringify({ ...s, name: nextName }));
    } catch { /* ignore */ }
    const who = $("#crmWho");
    if (who) {
      const b = who.querySelector("b");
      if (b) b.textContent = nextName || "Creator";
      const img = who.querySelector("img");
      if (img) img.src = creatorAvatar(linkedControlStaff(s) || s);
    }
    const msg = $("#crmProfileMsg");
    if (msg) msg.textContent = "Name saved";
  }

  function passwordFieldHTML(id, label, autocomplete) {
    return `<div class="crm-field crm-field-password">
      <label for="${esc(id)}">${esc(label)}</label>
      <div class="crm-pw-wrap">
        <input id="${esc(id)}" name="${esc(id)}" type="password" autocomplete="${esc(autocomplete)}" required minlength="4">
        <button type="button" class="crm-pw-toggle" data-crm-pw-toggle="${esc(id)}" aria-label="Show password" aria-pressed="false" title="Show password">${icon("eye")}</button>
      </div>
    </div>`;
  }

  function togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input || !btn) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", show ? "true" : "false");
    btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    btn.title = show ? "Hide password" : "Show password";
    btn.innerHTML = icon(show ? "eyeOff" : "eye");
  }

  async function submitChangePassword(s, form) {
    const msg = $("#crmPasswordMsg");
    const setMsg = (text, ok) => {
      if (!msg) return;
      msg.textContent = text || "";
      msg.style.color = ok ? "var(--crm-green)" : "var(--crm-pink, #f07178)";
    };
    if (!s || typeof AdminCore === "undefined" || !AdminCore.changeStaffPassword) {
      setMsg("Password change is unavailable right now", false);
      return;
    }
    const current = String(form?.crmPwCurrent?.value || "");
    const next = String(form?.crmPwNew?.value || "");
    const confirm = String(form?.crmPwConfirm?.value || "");
    if (!current || !next || !confirm) {
      setMsg("Fill in all password fields", false);
      return;
    }
    if (next !== confirm) {
      setMsg("New password and confirmation do not match", false);
      return;
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    setMsg("Updating password…", true);
    let r;
    try {
      r = await AdminCore.changeStaffPassword(s.email, current, next);
    } catch (err) {
      r = { ok: false, error: String(err?.message || err || "Could not change password") };
    }
    if (submitBtn) submitBtn.disabled = false;
    if (!r?.ok) {
      setMsg(r?.error || "Could not change password", false);
      return;
    }
    form.reset();
    $$("[data-crm-pw-toggle]", form).forEach((btn) => {
      const id = btn.getAttribute("data-crm-pw-toggle");
      const input = id ? document.getElementById(id) : null;
      if (input) input.type = "password";
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", "Show password");
      btn.title = "Show password";
      btn.innerHTML = icon("eye");
    });
    setMsg("Password updated — use the new password next time you sign in", true);
  }

  function renderProfile(root, s, view) {
    const extras = profileExtras(s.email);
    const api = socialApiState(s.email);
    const linked = linkedControlStaff(s) || s;
    const displayName = extras.name || linked.name || s.name || "";
    const creatorId = linked.creatorId || s.creatorId || "—";
    const referral = linked.referralCode || s.referralCode || "—";
    const bio = linked.bio || "";
    const loginId = creatorHeaderLabel(s).loginId;
    root.innerHTML = `
      <div class="crm-panel-view crm-section">
        <div class="crm-section-head">
          <div>
            <h3>${view === "settings" ? "Settings" : "Profile"}</h3>
            <p>Linked to Control Sub-admin · photo / bio / referral from that staff row.</p>
          </div>
        </div>
        <div class="crm-profile-hero">
          <img class="crm-profile-dp" src="${esc(creatorAvatar(linked))}" alt="">
          <div>
            <b>${esc(linked.name || displayName || "Creator")}</b>
            <small>${esc(loginId)}</small>
            ${bio ? `<p class="crm-profile-bio">${esc(bio)}</p>` : `<p class="crm-profile-bio muted">Bio is set on Control → Staff for this sub-admin.</p>`}
          </div>
        </div>
        <div class="crm-form-grid">
          <div class="crm-field"><label for="crmProfileName">Display name</label><input id="crmProfileName" value="${esc(displayName)}"></div>
          <div class="crm-field"><label>CRM login ID</label><input value="${esc(loginId)}" disabled></div>
          <div class="crm-field"><label>Staff email (Control)</label><input value="${esc(AdminCore.isRehanStaffEmail(linked.email || s.email || "") ? (linked.email || s.email || "") : AdminCore.staffLoginId(linked.email || s.email || ""))}" disabled></div>
          <div class="crm-field crm-locked-field"><label>Creator ID</label><input value="${esc(creatorId)}" disabled><p class="crm-locked-hint">Admin-side only</p></div>
          <div class="crm-field crm-locked-field"><label>Referral code</label><input value="${esc(referral)}" disabled><p class="crm-locked-hint">Admin-side only</p></div>
        </div>
        <div class="crm-section-head" style="margin-top:18px">
          <div>
            <h3>Change password</h3>
            <p>Updates the password for this CRM login (same Control-linked staff account).</p>
          </div>
        </div>
        <form class="crm-password-form" id="crmChangePasswordForm" action="#" method="post" autocomplete="off">
          ${passwordFieldHTML("crmPwCurrent", "Current password", "current-password")}
          ${passwordFieldHTML("crmPwNew", "New password", "new-password")}
          ${passwordFieldHTML("crmPwConfirm", "Confirm new password", "new-password")}
          <div class="crm-password-actions">
            <button type="submit" class="crm-btn crm-btn-primary" style="width:auto;padding:10px 18px">Update password</button>
            <p id="crmPasswordMsg" class="crm-err" style="margin:0"></p>
          </div>
        </form>
        <div class="crm-section-head" style="margin-top:18px">
          <div>
            <h3>Social API install</h3>
            <p>Opt in to connect YouTube / Instagram / Facebook trackers. Platform Performance stays offline until connected.</p>
          </div>
        </div>
        <div class="crm-api-grid" id="crmApiConnect">
          ${["youtube", "instagram", "facebook"].map((p) => {
            const label = p === "youtube" ? "YouTube tracker" : p === "instagram" ? "Instagram collect" : "Facebook collect";
            const on = !!api[p];
            return `<article class="crm-api-row" data-api-plat="${p}">
              <div>
                <strong>${label}</strong>
                <span>${p === "youtube" ? "Subscriber counts via YouTube Data API" : "Follower counts via Meta graph when tokens exist"}</span>
                <span class="crm-api-status${on ? " on" : ""}">${on ? "Connected" : "Not connected"}</span>
              </div>
              <button type="button" class="crm-btn ${on ? "crm-btn-ghost" : "crm-btn-primary"}" data-crm-api-toggle="${p}" style="width:auto;padding:8px 14px">${on ? "Disconnect" : "Install / Connect"}</button>
            </article>`;
          }).join("")}
        </div>
        <p id="crmProfileMsg" class="crm-err" style="color:var(--crm-green)"></p>
      </div>`;

    const nameInput = $("#crmProfileName");
    if (nameInput) {
      const save = () => persistProfileName(s, linked, nameInput.value);
      nameInput.addEventListener("change", save);
      nameInput.addEventListener("blur", save);
    }
    const pwForm = $("#crmChangePasswordForm");
    if (pwForm) {
      pwForm.addEventListener("submit", (e) => {
        e.preventDefault();
        submitChangePassword(s, pwForm);
      });
    }
  }

  async function refreshCreatorFromAdmin() {
    await Promise.all([
      typeof hydrateCatalogFromRemote === "function" ? hydrateCatalogFromRemote().catch(() => {}) : Promise.resolve(),
      typeof hydrateInstructorsFromRemote === "function" ? hydrateInstructorsFromRemote().catch(() => {}) : Promise.resolve(),
      typeof hydrateStaffFromRemote === "function" ? hydrateStaffFromRemote().catch(() => {}) : Promise.resolve(),
      typeof hydrateCommerceFromRemote === "function" ? hydrateCommerceFromRemote().catch(() => {}) : Promise.resolve(),
      typeof hydrateWebinarsFromRemote === "function" ? hydrateWebinarsFromRemote().catch(() => {}) : Promise.resolve()
    ]);
    if (typeof AdminCore !== "undefined" && AdminCore.ensureRehanCreator) {
      try { AdminCore.ensureRehanCreator(); } catch { /* ignore */ }
    }
    // Refresh session face/bio/contentProduction/commission from the linked staff row after KV hydrate.
    const s = session();
    if (s && typeof AdminCore !== "undefined" && AdminCore.staffRow) {
      const row = AdminCore.normalizeStaff(AdminCore.staffRow(s.email));
      if (row) {
        setStaffSession({
          ...s,
          ...row,
          password: undefined,
          photo: row.photo || s.photo || "",
          bio: row.bio || s.bio || "",
          faceKey: row.faceKey || s.faceKey || "",
          referralCode: row.referralCode || s.referralCode || "",
          creatorId: row.creatorId || s.creatorId || "",
          creatorEnabled: row.creatorEnabled != null ? row.creatorEnabled : s.creatorEnabled,
          commission: row.commission || s.commission,
          contentProduction: row.contentProduction || s.contentProduction
        });
      }
    }
  }

  function crmLiveFingerprint() {
    const cm = typeof getRemoteCommerce === "function" ? getRemoteCommerce() : {};
    const st = typeof getRemoteStaff === "function" ? getRemoteStaff() : {};
    const ct = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : {};
    const wb = typeof getRemoteWebinars === "function" ? getRemoteWebinars() : {};
    const s = session();
    const prod = s?.contentProduction ? JSON.stringify(s.contentProduction) : "";
    const commRule = s?.commission ? JSON.stringify(s.commission) : "";
    return [
      cm.updatedAt || "", (cm.orders || []).length, (cm.enrolls || []).length,
      (cm.commissions || []).length, (cm.payouts || []).length, (cm.refunds || []).length,
      st.updatedAt || "", (st.staff || []).length,
      ct.updatedAt || "", Object.keys(ct.edits || {}).length, (ct.extras || []).length,
      wb.updatedAt || "", (wb.webinars || []).length,
      s?.name || "", s?.bio || "", prod, commRule
    ].join("|");
  }

  function isCrmBusyEditing() {
    if ($("#crmSheetOverlay") || $("#crmCourseOverlay") || $("#crmStudentOverlay")) return true;
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = String(ae.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ae.isContentEditable) {
      const app = $("#crmApp");
      if (app && app.contains(ae)) return true;
    }
    return false;
  }

  let __crmLiveBusy = false;
  let __crmLastFp = "";
  let __crmPendingRender = false;

  async function liveSyncCrm(opts) {
    if (__crmLiveBusy) return;
    const app = $("#crmApp");
    const s = session();
    if (!s || !isCreatorStaff(s) || !app || app.classList.contains("crm-hidden")) return;
    const force = !!(opts && opts.force);
    __crmLiveBusy = true;
    try {
      await refreshCreatorFromAdmin();
      // Lucky Studio owns its DOM + workflow refresh — commerce live-sync must not
      // wipe the desk (crm-panel-view fade-up looks like a continuous flicker).
      if (usesLuckyStudio(s) && window.LuckyStudio && LuckyStudio.isActive && LuckyStudio.isActive()) {
        __crmLastFp = crmLiveFingerprint();
        __crmPendingRender = false;
        return;
      }
      const nextFp = crmLiveFingerprint();
      const changed = nextFp !== __crmLastFp;
      if (changed) __crmLastFp = nextFp;
      if (changed || force || __crmPendingRender) {
        if (isCrmBusyEditing()) {
          __crmPendingRender = true;
        } else {
          __crmPendingRender = false;
          try { renderShell(); } catch { /* ignore */ }
        }
      }
    } finally {
      __crmLiveBusy = false;
    }
  }

  function tryLogin(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    ensureCreatorSeed();
    const email = ($("#crmEmail")?.value || "").trim().toLowerCase();
    const password = $("#crmPassword")?.value || "";
    const err = $("#crmLoginErr");
    if (!email || !password) {
      if (err) err.textContent = "Enter your Bizgarh email and password";
      return false;
    }
    if (typeof AdminCore === "undefined" || !AdminCore.login) {
      if (err) err.textContent = "Auth is still loading — try again";
      return false;
    }
    // Rehan: only rehan@bizgarh.in — block rehan / rehan.khan / admin gmail aliases
    if (typeof AdminCore.isRehanCrmLoginAllowed === "function" && !AdminCore.isRehanCrmLoginAllowed(email)) {
      if (err) err.textContent = "Wrong email or password";
      return false;
    }
    // Password checked on the server (/api/auth/staff-login via AdminCore.login).
    if (err) err.textContent = "";
    Promise.resolve(AdminCore.login(email, password, ($("#crmTotp")?.value || ""))).then((r) => finishCrmLogin(r, err));
    return false;
  }

  function finishCrmLogin(r, err) {
    if (r?.needTotp) {
      $("#crmTotpWrap")?.classList.remove("crm-hidden");
      if (err) err.textContent = r.error || "Enter authenticator code";
      return false;
    }
    if (!r?.ok) {
      if (err) err.textContent = r?.error || "Wrong email or password";
      return false;
    }
    const staff = AdminCore.normalizeStaff(r.staff || session());
    if (!isCreatorStaff(staff)) {
      AdminCore.logout();
      if (err) err.textContent = "This login is not a creator account";
      return false;
    }
    Promise.resolve(refreshCreatorFromAdmin()).finally(() => {
      showApp();
    });
    return false;
  }

  function unmountOwnerDesk() {
    if (window.LuckyStudio && LuckyStudio.unmountOwner) LuckyStudio.unmountOwner();
    if (ownerMode && ownerMode.host) {
      try { ownerMode.host.innerHTML = ""; } catch { /* ignore */ }
    }
    ownerMode = null;
    if (typeof AdminCore !== "undefined" && AdminCore.clearCrmViewAs) AdminCore.clearCrmViewAs();
    // Drop any accidental CRM mesh left on Control after Back to list / route change.
    const stray = document.getElementById("crmMesh");
    if (stray && stray.parentNode) stray.parentNode.removeChild(stray);
    try { document.documentElement.removeAttribute("data-crm-theme"); } catch { /* ignore */ }
  }

  /**
   * Embed the same Creator CRM screens inside Control for one creator.
   * Requires owner/superadmin — enforced here, not only by hiding the menu.
   */
  /* desk332: Control may re-mount the owner desk (session check, route repaint). Remember the
   * section per creator so a re-mount reopens it instead of jumping back to Overview. */
  const OWNER_VIEW_KEY = "crmOwnerDeskViewV1";
  function rememberOwnerView() {
    if (!ownerMode || !ownerMode.staff) return;
    try {
      sessionStorage.setItem(OWNER_VIEW_KEY, JSON.stringify({
        email: studioEmailKey(ownerMode.staff.email),
        view: ownerMode.view || "dashboard"
      }));
    } catch { /* private mode */ }
  }
  function rememberedOwnerView(email) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(OWNER_VIEW_KEY) || "null");
      if (saved && saved.view && saved.email === studioEmailKey(email)) return saved.view;
    } catch { /* ignore */ }
    return "";
  }
  /** True when the desk is already on screen in `host`'s document for this creator. */
  function ownerDeskMountedFor(email) {
    if (!ownerMode || !ownerMode.staff || !ownerMode.host || !ownerMode.host.isConnected) return false;
    if (!ownerMode.host.querySelector("#crmApp")) return false;
    return studioEmailKey(ownerMode.staff.email) === studioEmailKey(email);
  }

  function mountOwnerDesk(host, opts) {
    opts = opts || {};
    if (!host) throw new Error("forbidden:crm:host");
    if (typeof AdminCore === "undefined" || !AdminCore.canAccessOwnerCrm || !AdminCore.canAccessOwnerCrm()) {
      throw new Error("forbidden:crm:owner");
    }
    const staff = AdminCore.setCrmViewAs(opts.email || opts.staff);
    if (!staff) throw new Error("forbidden:crm:staff");
    const prevView = ownerMode && ownerMode.staff && studioEmailKey(ownerMode.staff.email) === studioEmailKey(staff.email)
      ? ownerMode.view
      : rememberedOwnerView(staff.email);
    ensureCreatorSeed();
    ensureHandlers();
    unmountOwnerDesk();
    AdminCore.setCrmViewAs(staff);
    const theme = getTheme();
    ownerMode = {
      staff,
      view: normalizeCrmViewId(opts.view || prevView || "dashboard"),
      host,
      onBack: typeof opts.onBack === "function" ? opts.onBack : null
    };
    host.innerHTML = `
      <div class="owner-crm-desk" data-crm-theme="${esc(theme)}">
        <div data-owner-crm-banner></div>
        <div id="crmApp" class="crm-app owner-crm-app">
          <div class="crm-scrim" id="crmScrim" aria-hidden="true"></div>
          <aside class="crm-side" aria-label="Creator menu">
            <div class="crm-side-brand">
              <img src="/img/bizgarh-mark.svg" alt="">
              <span>Bizgarh</span>
            </div>
            <nav class="crm-nav" id="crmSideNav"></nav>
          </aside>
          <div class="crm-main">
            <header class="crm-top">
              <div style="display:flex;align-items:flex-start;gap:10px">
                <button type="button" class="crm-menu-btn" id="crmMenuBtn" aria-label="Open menu">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
                </button>
                <div>
                  <h1 id="crmPageTitle">Dashboard</h1>
                  <p class="crm-sub" id="crmPageSub">Creator-scoped metrics for your classrooms</p>
                </div>
              </div>
              <div class="crm-top-right">
                <button type="button" class="crm-icon-btn" id="crmBell" aria-label="Notifications">
                  <span id="crmBellIcon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.4 16h11.2"/><path d="M7 16v-5.1a5 5 0 0 1 10 0V16"/><path d="M10.2 16.2a1.8 1.8 0 0 0 3.6 0"/></svg></span>
                  <em class="crm-badge crm-hidden" id="crmBellBadge">0</em>
                </button>
                <div class="crm-who" id="crmWho"></div>
              </div>
            </header>
            <div id="crmNotesPanel" class="crm-notes crm-hidden"></div>
            <div id="crmView"></div>
          </div>
        </div>
      </div>`;
    renderShell();
    return staff;
  }

  function ensureHandlers() {
    if (handlersBound) return;
    handlersBound = true;

    // Delegated handlers — survive re-renders and automation hosts
    document.addEventListener("submit", (e) => {
      if (e.target && e.target.id === "crmLoginForm") tryLogin(e);
    });
    document.addEventListener("click", (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const ownerBack = t.closest("[data-owner-crm-back]");
      if (ownerBack) {
        e.preventDefault();
        doLogout();
        return;
      }
      const pwToggle = t.closest("[data-crm-pw-toggle]");
      if (pwToggle) {
        e.preventDefault();
        togglePasswordVisibility(pwToggle.getAttribute("data-crm-pw-toggle"), pwToggle);
        return;
      }
      if (t.closest("#crmPassBtn")) {
        tryLogin(e);
        return;
      }
      const themeBtn = t.closest(".crm-theme-toggle");
      if (themeBtn) {
        e.preventDefault();
        e.stopPropagation();
        const opt = t.closest(".crm-theme-opt");
        let next = getTheme() === "light" ? "dark" : "light";
        if (opt) next = opt.getAttribute("data-val") || next;
        else if (themeBtn.getAttribute("data-theme") === "light") next = "dark";
        else next = "light";
        applyTheme(next);
        setOpenSection("settings");
        // Keep current main view — theme toggle is sidebar-only
        const openSettings = document.querySelector('[data-crm-section="settings"]');
        $$(".crm-nav-group").forEach((g) => {
          const on = g === openSettings;
          g.classList.toggle("open", on);
          const head = g.querySelector("[data-crm-accordion]");
          if (head) head.setAttribute("aria-expanded", on ? "true" : "false");
        });
        $$(".crm-theme-toggle").forEach((el) => el.setAttribute("data-theme", next));
        return;
      }
      const accordion = t.closest("[data-crm-accordion]");
      if (accordion) {
        e.preventDefault();
        const id = accordion.getAttribute("data-crm-accordion");
        const group = accordion.closest(".crm-nav-group");
        const wasOpen = group?.classList.contains("open");
        $$(".crm-nav-group").forEach((g) => {
          g.classList.remove("open");
          const head = g.querySelector("[data-crm-accordion]");
          if (head) head.setAttribute("aria-expanded", "false");
        });
        if (!wasOpen && group) {
          group.classList.add("open");
          accordion.setAttribute("aria-expanded", "true");
          setOpenSection(id);
        } else {
          setOpenSection(wasOpen ? "" : id);
        }
        return;
      }
      const tut = t.closest("[data-crm-tutorial-lang]");
      if (tut) {
        e.preventDefault();
        const fromCard = !!tut.closest(".crm-tutorial-card");
        playTutorial(tut.getAttribute("data-crm-tutorial-lang"));
        if (fromCard) $("#crmApp")?.scrollIntoView({ block: "start" });
        return;
      }
      const tutHide = t.closest("[data-crm-tutorial-hide]");
      if (tutHide) {
        try { localStorage.setItem(TUTORIAL_HIDE_KEY, "1"); } catch { /* ignore */ }
        tutHide.closest(".crm-tutorial-card")?.remove();
        return;
      }
      const nav = t.closest("[data-crm-nav]");
      if (nav) {
        e.preventDefault();
        $("#crmApp")?.classList.remove("nav-open");
        goView(nav.getAttribute("data-crm-nav"));
        // From a card low on the dashboard, the new page still starts at its top.
        if (nav.classList.contains("crm-go")) $("#crmApp")?.scrollIntoView({ block: "start" });
        return;
      }
      if (t.closest("#crmMenuBtn")) {
        $("#crmApp")?.classList.add("nav-open");
        return;
      }
      if (t.closest("#crmScrim")) {
        $("#crmApp")?.classList.remove("nav-open");
        return;
      }
      if (t.closest("[data-crm-open-profile]") || t.closest("#crmWho")) {
        e.preventDefault();
        $("#crmApp")?.classList.remove("nav-open");
        goView("profile");
        return;
      }
      if (t.closest("#crmBell")) {
        const panel = $("#crmNotesPanel");
        if (!panel) return;
        const open = !panel.classList.contains("crm-hidden");
        if (open) {
          panel.classList.add("crm-hidden");
          return;
        }
        const s = session();
        const list = typeof myNotes === "function" ? myNotes(s.email).slice(0, 12) : [];
        panel.innerHTML = `<header><span>Notifications</span><button type="button" class="crm-btn crm-btn-ghost" id="crmNotesClose" style="width:auto;padding:4px 10px">Close</button></header>` +
          (list.length
            ? `<ul>${list.map((n) => `<li><b>${esc(n.title || "Note")}</b><span>${esc(n.body || "")}</span></li>`).join("")}</ul>`
            : `<div class="empty">No notifications yet.</div>`);
        panel.classList.remove("crm-hidden");
        if (typeof markNotesRead === "function") markNotesRead(s.email);
        const badge = $("#crmBellBadge");
        if (badge) badge.classList.add("crm-hidden");
        return;
      }
      if (t.closest("#crmNotesClose")) {
        $("#crmNotesPanel")?.classList.add("crm-hidden");
      }
      const sheetClose = t.closest("[data-crm-sheet-close]");
      if (sheetClose) {
        e.preventDefault();
        closeAnalyticsSheet();
        return;
      }
      const sheetBack = t.closest("[data-crm-sheet-back]");
      if (sheetBack) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openAnalyticsSheet(sheetBack.getAttribute("data-crm-sheet-back"), s, 1);
        return;
      }
      const sheetDeep = t.closest("[data-crm-sheet-deep]");
      if (sheetDeep) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openAnalyticsSheet(sheetDeep.getAttribute("data-crm-sheet-deep"), s, 2);
        return;
      }
      const sheetBtn = t.closest("[data-crm-sheet]");
      if (sheetBtn) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openAnalyticsSheet(sheetBtn.getAttribute("data-crm-sheet"), s, 1);
        return;
      }
      const studentClose = t.closest("[data-crm-student-close]");
      if (studentClose) {
        e.preventDefault();
        closeStudentProfile();
        return;
      }
      const studentTxn = t.closest("[data-crm-student-txn]");
      if (studentTxn) {
        e.preventDefault();
        e.stopPropagation();
        const s = session();
        if (!s) return;
        openStudentProfile(s, studentTxn.getAttribute("data-crm-student-txn"), "txn");
        return;
      }
      const studentSupport = t.closest("[data-crm-student-support]");
      if (studentSupport) {
        e.preventDefault();
        e.stopPropagation();
        const s = session();
        if (!s) return;
        openStudentProfile(s, studentSupport.getAttribute("data-crm-student-support"), "support");
        return;
      }
      const studentOpen = t.closest("[data-crm-student]");
      if (studentOpen) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openStudentProfile(s, studentOpen.getAttribute("data-crm-student"), "identity");
        return;
      }
      const finSheet = t.closest("[data-crm-fin-sheet]");
      if (finSheet) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openFinanceSheet(finSheet.getAttribute("data-crm-fin-sheet"), s, 1);
        return;
      }
      const finDeep = t.closest("[data-crm-fin-deep]");
      if (finDeep) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openFinanceSheet(finDeep.getAttribute("data-crm-fin-deep"), s, 2);
        return;
      }
      const finBack = t.closest("[data-crm-fin-back]");
      if (finBack) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        openFinanceSheet(finBack.getAttribute("data-crm-fin-back"), s, 1);
        return;
      }
      const courseOpen = t.closest("[data-crm-course-open]");
      if (courseOpen) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        const kind = courseOpen.getAttribute("data-crm-course-open");
        const id = courseOpen.getAttribute("data-id");
        let item = null;
        if (kind === "course") item = ownedCatalogCourses(s).find((c) => c.id === id);
        else if (kind === "mentorship") item = ownedMentorships(s).map(mentorshipAsCard).find((c) => c.id === id);
        else if (kind === "webinar") item = ownedWebinars(s).map(webinarAsCard).find((c) => c.id === id);
        if (item) openCoursePopup(item, kind === "course" ? "course" : kind);
        return;
      }
      if (t.closest("[data-crm-course-close]")) {
        e.preventDefault();
        closeCoursePopup();
        return;
      }
      const apiToggle = t.closest("[data-crm-api-toggle]");
      if (apiToggle) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        const plat = apiToggle.getAttribute("data-crm-api-toggle");
        const api = socialApiState(s.email);
        api[plat] = !api[plat];
        saveSocialApiState(s.email, api);
        // Keep a marker link so connected platforms are identifiable offline
        const links = socialLinks(s.email);
        if (api[plat] && !links[plat]) {
          const defaults = {
            youtube: "https://www.youtube.com/@bizgarh",
            instagram: "https://www.instagram.com/bizgarh",
            facebook: "https://www.facebook.com/profile.php?id=61596658659941"
          };
          links[plat] = defaults[plat] || "connected";
          saveSocialLinks(s.email, links);
        }
        renderProfile($("#crmView"), s, "profile");
        const msg = $("#crmProfileMsg");
        if (msg) msg.textContent = api[plat] ? (plat + " connected") : (plat + " disconnected");
        return;
      }
      const revMode = t.closest("[data-crm-rev-mode]");
      if (revMode) {
        e.preventDefault();
        localStorage.setItem("crmAnalyticsRevMode", revMode.getAttribute("data-crm-rev-mode") || "weekly");
        const s = session();
        const root = $("#crmView");
        if (s && root && currentView() === "analytics") renderAnalytics(root, s);
        return;
      }
      const scriptPost = t.closest("[data-studio-script-post]");
      if (scriptPost) {
        e.preventDefault();
        postPendingScripts(session());
        return;
      }
      const scriptCancel = t.closest("[data-studio-script-cancel]");
      if (scriptCancel) {
        e.preventDefault();
        pendingScriptFiles = [];
        paintScriptPending("");
        return;
      }
      const browse = t.closest("[data-studio-browse]");
      if (browse) {
        e.preventDefault();
        const kind = browse.getAttribute("data-studio-browse");
        const input = $(`[data-studio-file="${kind}"]`);
        if (input) input.click();
        return;
      }
      const dropzone = t.closest("[data-studio-drop]");
      if (dropzone && !t.closest("[data-studio-browse]") && !t.closest(".crm-drop-input")) {
        const kind = dropzone.getAttribute("data-studio-drop");
        const input = dropzone.querySelector("[data-studio-file]");
        if (input) input.click();
        return;
      }
      const view = t.closest("[data-studio-view]");
      if (view) {
        e.preventDefault();
        openScriptViewer(
          view.getAttribute("data-id"),
          view.getAttribute("data-name"),
          view.getAttribute("data-download-path")
        );
        return;
      }
      const dl = t.closest("[data-studio-dl]");
      if (dl) {
        e.preventDefault();
        downloadStudioBlob(
          dl.getAttribute("data-id"),
          dl.getAttribute("data-name"),
          dl.getAttribute("data-download-path")
        );
        return;
      }
      const move = t.closest("[data-script-move]");
      if (move) {
        e.preventDefault();
        const s = session();
        if (!s || move.disabled) return;
        move.disabled = true;
        moveRemoteScript(s.email, move.getAttribute("data-id"), move.getAttribute("data-script-move"))
          .then(() => paintStudioList("scripts", s))
          .catch((err) => { move.disabled = false; alert(err.message || "Could not move the script"); });
        return;
      }
      const del = t.closest("[data-studio-del]");
      if (del) {
        e.preventDefault();
        const s = session();
        if (!s) return;
        const kind = del.getAttribute("data-studio-del");
        const id = del.getAttribute("data-id");
        if (!confirm(kind === "study" ? "Delete this study material?" : "Delete this file from Creator Studio?")) return;
        deleteStudioItem(kind, id, s);
        return;
      }
    });

    document.addEventListener("change", (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const fileInput = t.closest("[data-studio-file]");
      if (fileInput) {
        const kind = fileInput.getAttribute("data-studio-file");
        const s = session();
        addStudioFiles(kind, fileInput.files, s);
        fileInput.value = "";
        return;
      }
      // Editing queue status is display-only for creators (admin/Control updates it)
    });

    document.addEventListener("dragenter", (e) => {
      const zone = e.target instanceof Element ? e.target.closest("[data-studio-drop]") : null;
      if (!zone) return;
      e.preventDefault();
      zone.classList.add("dragover");
    });
    document.addEventListener("dragover", (e) => {
      const zone = e.target instanceof Element ? e.target.closest("[data-studio-drop]") : null;
      if (!zone) return;
      e.preventDefault();
      zone.classList.add("dragover");
    });
    document.addEventListener("dragleave", (e) => {
      const zone = e.target instanceof Element ? e.target.closest("[data-studio-drop]") : null;
      if (!zone) return;
      if (e.relatedTarget instanceof Node && zone.contains(e.relatedTarget)) return;
      zone.classList.remove("dragover");
    });
    document.addEventListener("drop", (e) => {
      const zone = e.target instanceof Element ? e.target.closest("[data-studio-drop]") : null;
      if (!zone) return;
      e.preventDefault();
      zone.classList.remove("dragover");
      const kind = zone.getAttribute("data-studio-drop");
      addStudioFiles(kind, e.dataTransfer?.files, session());
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target instanceof Element && e.target.matches(".crm-go")) { e.target.click(); return; }
      if ((e.key === "Enter" || e.key === " ") && e.target && e.target.closest && e.target.closest("#crmWho")) {
        e.preventDefault();
        goView("profile");
        return;
      }
      if (e.key !== "Escape") return;
      if ($("#crmScriptViewer")) {
        closeScriptViewer();
        return;
      }
      if ($("#crmCourseOverlay")) {
        closeCoursePopup();
        return;
      }
      if ($("#crmStudentOverlay")) {
        closeStudentProfile();
        return;
      }
      closeAnalyticsSheet();
    });

    window.addEventListener("hashchange", () => {
      if (isOwnerDesk()) return; // Control owns the hash (#crm/…)
      if (__crmHashRenderLock) return; // goView already painted once
      const h = String(location.hash || "").replace(/^#/, "");
      if (h === "review-approval") {
        withHashRenderLock(() => { location.hash = "editing-queue"; });
        return;
      }
      // Lucky Studio listens for hashchange itself — avoid a second shell paint.
      if (usesLuckyStudio() && window.LuckyStudio && LuckyStudio.isActive && LuckyStudio.isActive()) {
        ensureCrmMesh({ restart: false });
        return;
      }
      if (!$("#crmApp")?.classList.contains("crm-hidden")) renderShell();
      ensureCrmMesh({ restart: false });
    });
  }

  async function boot() {
    // Control loads this file for owner CRM embed only — do not take over /control.
    if (document.documentElement.classList.contains("control-html")) {
      ensureHandlers();
      return;
    }
    ensureHandlers();
    ensureCrmMesh({ restart: true });
    applyTheme(getTheme());
    clearLoginFields();
    await refreshCreatorFromAdmin();
    ensureCreatorSeed();
    const existing = session();
    const rehanSession = existing && typeof AdminCore !== "undefined" && AdminCore.isRehanStaffEmail
      && AdminCore.isRehanStaffEmail(existing.email);
    if (rehanSession && !(AdminCore.hasRehanCrmPasswordOk && AdminCore.hasRehanCrmPasswordOk())) {
      // Stale / passwordless Rehan session — force a real CRM password login.
      try { AdminCore.logout(); } catch { /* ignore */ }
      showLogin();
    } else if (existing && isCreatorStaff(existing)) {
      showApp();
      // Confirm the server-side staff cookie; drop to login if it is gone.
      if (typeof AdminCore !== "undefined" && AdminCore.ensureServerSession) {
        AdminCore.ensureServerSession().then((ok) => { if (!ok) showLogin(); });
      }
    } else if (typeof AdminCore !== "undefined" && AdminCore.adoptPublicUser && AdminCore.adoptPublicUser()) {
      const s = session();
      if (s && isCreatorStaff(s) && !(AdminCore.isRehanStaffEmail && AdminCore.isRehanStaffEmail(s.email))) showApp();
      else showLogin();
    } else {
      showLogin();
    }

    // Keep mesh playing + live-sync CRM data on tab visibility / focus / cross-tab updates / short poll.
    // Do NOT hard-restart mesh animations on every focus/pageshow — that flashes the backdrop.
    __crmLastFp = crmLiveFingerprint();
    window.addEventListener("pageshow", () => {
      if (isOwnerDesk()) return;
      ensureCrmMesh({ restart: false });
      liveSyncCrm();
    });
    window.addEventListener("focus", () => { if (!isOwnerDesk()) liveSyncCrm(); });
    document.addEventListener("visibilitychange", () => {
      if (isOwnerDesk()) return;
      if (document.visibilityState === "visible") {
        ensureCrmMesh({ restart: false });
        liveSyncCrm();
      }
    });
    window.addEventListener("storage", (ev) => {
      if (isOwnerDesk()) return;
      const key = String(ev.key || "");
      if (/tradeshala(Orders|Payments|Refunds|Commissions|Payouts|AllEnrolls|Users|Staff|Courses|Lives)/i.test(key)) {
        liveSyncCrm({ force: true });
      }
    });
    window.addEventListener("bizgarh:commerce", () => { if (!isOwnerDesk()) liveSyncCrm({ force: true }); });
    window.addEventListener("bizgarh:staff", () => { if (!isOwnerDesk()) liveSyncCrm({ force: true }); });
    if (!window.__bizgarhCrmLiveTimer) {
      window.__bizgarhCrmLiveTimer = setInterval(() => {
        if (isOwnerDesk() || document.documentElement.classList.contains("crm-uploading")) return;
        if (document.visibilityState === "visible") liveSyncCrm();
      }, 12000);
    }
    // desk329: keep Scripts / Recordings / Editing Queue / Content Library live (creator + Control).
    if (!window.__bizgarhStudioLiveTimer) {
      window.__bizgarhStudioLiveTimer = setInterval(() => {
        if (document.visibilityState === "visible") refreshStudioView();
      }, 5000); // desk342: status changes from Control show within seconds
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshStudioView();
    });
    window.addEventListener("focus", () => refreshStudioView());
    try {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const onMotion = () => { if (!isOwnerDesk()) ensureCrmMesh({ restart: false }); };
      if (mq.addEventListener) mq.addEventListener("change", onMotion);
      else if (mq.addListener) mq.addListener(onMotion);
    } catch { /* ignore */ }
  }

  /* ---------- desk346: tell an open page when a newer version of the site is live ----------
   * Pages like Lucky's CRM stay open for hours; their data refreshes, but the code doesn't. A status
   * added on the server then showed with an old label. Every few minutes this compares the script
   * version in the live HTML with the one running here and offers a one-click refresh. */
  const RUNNING_VERSION = (() => {
    const el = document.querySelector('script[src*="/js/creator-crm.js"]');
    const m = el && /[?&]v=([\w.-]+)/.exec(el.getAttribute("src") || "");
    return m ? m[1] : "";
  })();
  let updateBannerShown = false;
  let lastVersionCheck = 0;

  async function checkForNewVersion() {
    if (anyUploadRunning()) return; // desk381: "Refresh now" would stop the upload
    if (!RUNNING_VERSION || updateBannerShown || document.visibilityState !== "visible") return;
    if (Date.now() - lastVersionCheck < 60 * 1000) return; // at most once a minute
    lastVersionCheck = Date.now();
    try {
      const res = await fetch(location.pathname + "?vcheck=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return;
      const m = /\/js\/creator-crm\.js\?v=([\w.-]+)/.exec(await res.text());
      if (m && m[1] !== RUNNING_VERSION) showUpdateBanner();
    } catch { /* offline — try again later */ }
  }

  function showUpdateBanner() {
    if (updateBannerShown) return;
    updateBannerShown = true;
    const bar = document.createElement("div");
    bar.className = "crm-update-banner";
    bar.setAttribute("role", "status");
    bar.innerHTML = `<span>A new version of Bizgarh is live.</span><button type="button" data-crm-update-reload>Refresh now</button>`;
    bar.querySelector("[data-crm-update-reload]").addEventListener("click", () => location.reload());
    document.body.appendChild(bar);
  }

  if (RUNNING_VERSION && !window.__bizgarhVersionTimer) {
    window.__bizgarhVersionTimer = setInterval(checkForNewVersion, 3 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForNewVersion(); });
  }

  window.CreatorCrm = {
    mountOwnerDesk,
    unmountOwnerDesk,
    isOwnerMounted: () => isOwnerDesk(),
    ownerDeskMountedFor,
    mountAdminApproval,
    ownerHasFullEdit,
    usesLuckyStudio,
    renderShell,
    openScriptViewer,
    SCRIPTS_LEAD
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
/* cache-bust desk302: CRM login surfaces password_reset_required when retired Rehan8055 is the only KV secret */
/* cache-bust desk303: hide anandbasu.official@gmail.com from Control/CRM counts & lists */
/* cache-bust desk316: Lucky Yadav Creator Studio hand-off (Lucky-only; other CRMs unchanged) */
/* cache-bust desk316: stop /creator CRM flicker (hash lock + mesh + Lucky live-sync skip) */
/* cache-bust desk316: durable Scripts + Recording Submissions (R2 + KV) */
/* cache-bust desk317: owner Posts PDF/Word scripts from scoped Creator Studio Scripts */
/* cache-bust desk318: owner Scripts reuse crm-dropzone + Post/Cancel */
/* cache-bust desk319: script uploads fall back to SALES KV when MEDIA unbound */
/* cache-bust desk321: single Scripts lead line + View (PDF/DOCX) for scripts */
/* cache-bust desk323: expose openScriptViewer for Lucky Studio */
/* cache-bust desk324: Scripts line inside the card for every sub-admin CRM */
/* cache-bust desk328: recording upload progress bar */
/* cache-bust desk329: live Creator Studio views + Editing Queue / Content Library from workflow */
/* cache-bust desk330: per-file upload progress for recordings + scripts */
/* cache-bust desk331: scripts upload straight away (no Post script step) */
/* cache-bust desk332: owner desk keeps its section across Control repaints */
/* cache-bust desk335: fresh /img DP URLs */
/* cache-bust desk336: video editing workflow (Under Review → Editing → Client Review → Completed) */
/* cache-bust desk341: Control sidebar — Approval & Review replaces Users/Leads */
/* cache-bust desk342: Approval & Review status menu; Lucky sees videos after Editing */
/* cache-bust desk343: one row per video; Control status menu = Under Review / Editing */
/* cache-bust desk345: Post Review + creator Approve / Deny */
/* cache-bust desk346: status fallback + new-version banner */
/* cache-bust desk347: creator row + Lucky's edit row */
/* cache-bust desk351: no lead line / Lucky's edit tag in Approval & Review */
/* cache-bust desk352: desk351 URL was cached with the old file */
/* cache-bust desk353: Completed form + client decision beside Actions */
/* cache-bust desk354: Client column in Approval & Review */
/* cache-bust desk355: Deny without a reason */
/* cache-bust desk357: Content Library View popup */
/* cache-bust desk359: Delete removes the raw recording too */
/* cache-bust desk360: Approval & Review never stuck on Loading */
/* cache-bust desk361: Cancel a raw video upload */
/* cache-bust desk373: Control → CRM → Lucky opens his own Creator Studio */
/* cache-bust desk381: uploads resume after a lock or drop; uploaded videos list; Try again */
/* cache-bust desk382: uploads go on with the screen off and continue by themselves after a reload */
/* cache-bust desk388: Total Revenue = the creator's 50% of course revenue (paid − GST − platform fee) */
/* cache-bust desk390: Print in the script viewer */
/* cache-bust desk391: script prints without the browser's date, title and link lines */
/* cache-bust desk392: Client Review Approve / Deny with feedback for Control */
/* cache-bust desk393: same code as desk392 at a new address; the edge kept an old file under the last one */
/* cache-bust desk394: Editing Queue: feedback only after Deny, no Lucky buttons or notes */
/* cache-bust desk395: an approved video shows Approved only; its details are filled in on Approval & Review */
/* cache-bust desk396: same code as desk395; scripts and styles are now cached for 5 minutes, not a year */
/* cache-bust desk397: no "Approved from / by" line under the title; the Approved badge says it */
/* cache-bust desk398: Approval & Review can complete a video without Client Review */
/* cache-bust desk399: steady recording uploads on phones */
/* cache-bust desk412: Total Revenue cards show the exact amount (₹2,469.50), not ₹2.5K */
/* cache-bust desk413: the creator's name, small, at the top of every printed script page */
/* cache-bust desk414: Payment Collection Report without the collected total and the email column */
/* cache-bust desk415: Creator net in the payment report is the creator's 50% share */
/* cache-bust desk416: Revenue Reports, Today, period and course-wise revenue show the creator's 50% */
/* cache-bust desk417: dashboard cards open their page from the side menu */
/* cache-bust desk418: Revenue Reports without Avg order */
/* cache-bust desk419: tickets go to the desk; the phone may be locked during an upload */
/* cache-bust desk420: the creator's name shows on every script when it is opened, Word files too, not only on paper */
/* cache-bust desk421: desk419 and desk420 together */
/* cache-bust desk422: CRM Tutorial page and dashboard card, Hindi and English video */
/* cache-bust desk424: Atif and Tabrej sign in with @bizgarh.in */
