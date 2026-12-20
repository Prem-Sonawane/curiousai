// Test only. Replaces Firebase, Chart.js and jsPDF, so nothing leaves the computer.
globalThis.ops = [];
globalThis.pdfText = [];
globalThis.docs = { completedSessions: [], sessionRequests: [] };
globalThis.alert = (m) => ops.push(`alert ${m}`);
globalThis.confirm = (m) => { ops.push(`confirm ${m}`); return true; };

(() => {
  const collection = (name) => {
    const query = (status) => ({
      where: (_field, _op, value) => query(value),
      orderBy: () => query(status),
      onSnapshot: (next) => {
        const rows = docs[name].filter((d) => !status || d.data.status === status);
        next({ docs: rows.map((d) => ({ id: d.id, data: () => d.data })) });
        return () => {};
      },
    });
    return {
      ...query(),
      add: async () => { ops.push(`add ${name}`); },
      doc: (id) => ({
        set: async () => { ops.push(`set ${name}/${id}`); },
        update: async (d) => { ops.push(`update ${name}/${id} ${d.status}`); },
        delete: async () => { ops.push(`delete ${name}/${id}`); },
        get: async () => ({ exists: false, data: () => ({}) }),
        onSnapshot: () => () => {},
      }),
    };
  };
  const auth = {
    currentUser: null,
    signInWithPhoneNumber: async () => { ops.push("sendOTP"); return { confirm: async () => ({ user: { uid: "u1" } }) }; },
    signInWithEmailAndPassword: async () => ({}),
    signOut: async () => {},
  };
  globalThis.firebase = {
    initializeApp() {},
    auth: Object.assign(() => auth, { RecaptchaVerifier: class { clear() {} } }),
    firestore: Object.assign(() => ({ collection }), { FieldValue: { serverTimestamp: () => 0 } }),
  };

  globalThis.Chart = class { destroy() {} };

  const pdf = {
    getTextWidth: (t) => { if (typeof t !== "string") throw new TypeError("PDF text must be a string"); return t.length; },
    splitTextToSize: (t) => [t],
    text: (t) => {
      for (const part of [t].flat()) {
        if (typeof part !== "string") throw new TypeError("PDF text must be a string");
        pdfText.push(part);
      }
    },
    output: () => new Blob(["pdf"]),
  };
  globalThis.jspdf = { jsPDF: function () { return new Proxy(pdf, { get: (o, k) => o[k] ?? (() => {}) }); } };
})();
