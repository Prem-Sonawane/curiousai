// Test only. Runs inside the page, after script.js, at the window size the test chose.
// Opens every admin view with realistic data and measures it: nothing wider than the
// window, Refresh and Logout at the top right, the navigation visible, tables using the
// width on a laptop, and large enough controls with nothing clipped on a phone.
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
const measured = [];
const check = (ok, message) => { if (!ok) failures.push(`${innerWidth}px: ${message}`); };
const at = (day) => ({ toDate: () => new Date(2026, 11, day, 10, 5), toMillis: () => new Date(2026, 11, day, 10, 5).getTime() });
const visibleBox = (node) => { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== "hidden" ? r : null; };

async function sampleReport() {
  interviewEngine = interviewEngine || await loadInterviewEngine();
  const interview = interviewEngine.createInterview({ sessionId: "layout" });
  while (interview.current()) interview.answer({ selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  return interviewEngine.buildReport({ profile: interviewEngine.addAptitude(profile, interviewEngine.createActivity().results()), ruledOut, picks: ["doctor", "designer", "lawyer", "entrepreneur", "software_engineer"] });
}

function measure(view) {
  const width = innerWidth;
  const mobile = width <= 760;
  measured.push(view);
  check(document.documentElement.scrollWidth <= width + 1, `${view}: page is ${document.documentElement.scrollWidth}px wide`);
  const header = document.querySelector("#adminDashboard .adm-header").getBoundingClientRect();
  for (const id of ["btnAdminRefresh", "btnAdminLogout"]) {
    const r = visibleBox($(id));
    check(r && r.top - header.top < 70 && r.right >= width - 140 && r.right <= width, `${view}: ${id} is not at the top right (${r && [Math.round(r.top - header.top), Math.round(r.right)]})`);
    if (mobile) check(r && r.height >= 44, `${view}: ${id} is too small to tap`);
  }
  for (const id of ["admNavHistory", "admNavReports", "allowAllToggle"]) {
    const node = id === "allowAllToggle" ? document.querySelector(".adm-switch") : $(id);
    const r = visibleBox(node);
    check(r && r.left >= 0 && r.right <= width, `${view}: ${id} not fully visible`);
    if (mobile && id !== "allowAllToggle") check(r && r.height >= 44, `${view}: ${id} is too small to tap`);
  }
  for (const stat of document.querySelectorAll("#adminDashboard .adm-stat")) {
    const r = visibleBox(stat);
    check(r && r.left >= 0 && r.right <= width, `${view}: a statistic is cut off`);
  }
  if (!mobile) check(header.height <= 150, `${view}: header is ${Math.round(header.height)}px tall`);
  const section = $(ADMIN_SECTIONS[_adminView.name]);
  // Nothing in the view sticks out of the window or is cut off inside its cell.
  for (const node of section.querySelectorAll("*")) {
    const r = visibleBox(node);
    if (!r || node.closest(".adm-menu") || node.closest(".report-body") || (mobile && node.closest("thead"))) continue; // a phone's table headings are hidden
    check(r.right <= width + 1 && r.left >= -1, `${view}: ${node.tagName}.${node.className} outside the window (${Math.round(r.left)}–${Math.round(r.right)})`);
  }
  for (const td of section.querySelectorAll("td")) {
    check(td.scrollWidth <= td.clientWidth + 1, `${view}: "${td.textContent.slice(0, 30)}" is clipped`);
  }
  const table = section.querySelector(".adm-table");
  if (table && !mobile) check(table.getBoundingClientRect().width >= width - 80, `${view}: table uses ${Math.round(table.getBoundingClientRect().width)} of ${width}px`);
  if (table && mobile) {
    check(getComputedStyle(table.querySelector("tr")).display === "block" || !table.querySelector("tbody tr"), `${view}: table rows not stacked on a phone`);
    check(table.querySelector("thead").getBoundingClientRect().height <= 1, `${view}: table header still shown on a phone`);
  }
  if (mobile) {
    // The search box's visible control is its frame, which holds the icon and the field.
    for (const node of [...section.querySelectorAll("button, select, input:not(.adm-search-input), tr.is-openable, .adm-search-wrap"), ...section.querySelectorAll(".adm-req-actions button")]) {
      const r = visibleBox(node);
      if (r && !node.closest(".adm-menu") && !node.closest(".report-body")) check(r.height >= 44, `${view}: ${node.tagName} "${(node.textContent || node.getAttribute("aria-label") || "").trim().slice(0, 24)}" is ${Math.round(r.height)}px tall`);
    }
  }
  const back = section.querySelector("[data-admin-back]");
  if (_adminView.name !== "home") check(back && visibleBox(back), `${view}: no visible Back button`);
}

async function run() {
  docs.admins = [{ id: "boss", data: {} }];
  const long = "Aarav Venkataraman Subramaniam-Krishnamurthy";
  docs.sessionRequests = [
    { id: "PendingRegistration1", data: { uid: "u1", name: long, age: "15", city: "Sri Venkateswara Vidyalaya, Tiruchirappalli", phone: "9876543210", email: "aarav.venkataraman.subramaniam@example-school.invalid", status: "pending", createdAt: at(5) } },
    { id: "ApprovedRegistratn02", data: { uid: "u1", name: "Riya Shah", age: "16", city: "Pune", phone: "9876543211", email: "riya@example.invalid", status: "approved", createdAt: at(3) } },
    { id: "AutoAdmittedRegist03", data: { uid: "u2", name: "Zoya Khan", age: "15", city: "Thane", phone: "9876543212", email: "zoya@example.invalid", status: "pending", autoAdmitted: true, createdAt: at(4) } },
    { id: "RejectedRegistratn04", data: { uid: "u3", name: "Kabir Rao", age: "17", city: "Nashik", phone: "9876543213", email: "kabir@example.invalid", status: "rejected", createdAt: at(1) } },
  ];
  const report = await sampleReport();
  docs.studentReports = [{ id: "ApprovedRegistratn02", data: { registrationId: "ApprovedRegistratn02", uid: "u1", name: long, age: "16", city: "Sri Venkateswara Vidyalaya, Tiruchirappalli", phone: "+919876543211", email: "riya@example.invalid",
    stream: "Arts / Humanities", streamId: "ARTS", report: JSON.stringify(report), createdAt: at(6), updatedAt: at(6), registrationCreatedAt: at(3) } }];
  docs.completedSessions = [
    { id: "old-1", data: { name: "Ishaan Mehta", age: "15", city: "Mumbai", phone: "9876500001", email: "i@example.invalid", reportData: { streamRecommendation: "Science (PCM)" }, completedAt: at(2) } },
    { id: "old-2", data: { name: "Dana", age: "16", city: "Goa", phone: "9876500002", email: "d@example.invalid", reportData: { streamRecommendation: "Commerce" } } },
  ];
  switchUser({ uid: "boss" });
  if (!(await openAdminDashboard())) { failures.push("admin dashboard did not open"); return; }
  await wait(450); // the cards' fade-in has finished, and nothing redraws them meanwhile
  measure("home");
  for (const card of document.querySelectorAll("#pendingRequestsGrid .adm-req-card")) check(getComputedStyle(card).opacity === "1", "home: a pending card is still fading in");
  showAdminView("history"); await wait(30); measure("history");
  showAdminView("reports"); await wait(30); measure("reports");
  showAdminView("folder", { folder: "2026" }); await wait(30); measure("2026 folder");
  showAdminView("folder", { folder: "2027" }); await wait(30); measure("2027 folder");
  document.querySelector("#admFolderBody tr.is-openable").click();
  for (let i = 0; i < 200 && !$("admViewerBody").querySelector(".report-sheet"); i++) await wait(10);
  measure("report");
  const pdf = getComputedStyle($("admViewerPdf"));
  check(!$("admViewerPdf").disabled && pdf.backgroundColor !== "rgba(0, 0, 0, 0)", `report: the PDF button has no background (${pdf.backgroundColor})`);
  for (const sheet of $("admViewerBody").querySelectorAll(".report-sheet")) check(sheet.getBoundingClientRect().right <= innerWidth + 1, "report: a sheet is wider than the window");
}

addEventListener("load", () => Promise.race([run(), wait(20_000).then(() => failures.push("stuck"))])
  .catch((e) => failures.push(String(e.stack || e)))
  .then(() => fetch("/result", { method: "POST", body: JSON.stringify({ failures: [...new Set(failures)], measured, width: innerWidth }) })));
