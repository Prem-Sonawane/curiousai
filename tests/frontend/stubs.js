// Test only. Replaces Firebase and Chart.js, so nothing leaves the computer.
globalThis.ops = [];
globalThis.docs = { completedSessions: [], sessionRequests: [], admins: [] };
globalThis.readError = null; // set to make every document read fail
// Every network request the page makes, apart from the final test result.
globalThis.networkLog = [];
{
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, ...rest) => { if (url !== "/result") networkLog.push(String(url)); return realFetch(url, ...rest); };
}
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
        get: async () => {
          ops.push(`get ${name}/${id}`);
          if (readError) throw readError;
          const found = docs[name]?.find((d) => d.id === id);
          return { exists: !!found, data: () => found?.data };
        },
        onSnapshot: () => () => {},
      }),
    };
  };
  const authListeners = [];
  globalThis.switchUser = (user) => { auth.currentUser = user; authListeners.forEach((f) => f(user)); };
  const auth = {
    currentUser: null,
    signInWithPhoneNumber: async () => { ops.push("sendOTP"); return { confirm: async () => ({ user: { uid: "u1" } }) }; },
    // Test accounts: the email is also the uid. Any other password fails.
    signInWithEmailAndPassword: async (email, password) => {
      if (password !== "correct") throw new Error("wrong password");
      switchUser({ uid: email });
    },
    signOut: async () => { ops.push("signOut"); switchUser(null); },
    onAuthStateChanged: (listener) => { authListeners.push(listener); },
  };
  globalThis.firebase = {
    initializeApp() {},
    auth: Object.assign(() => auth, { RecaptchaVerifier: class { clear() {} } }),
    firestore: Object.assign(() => ({ collection }), { FieldValue: { serverTimestamp: () => 0 } }),
  };

  globalThis.Chart = class { destroy() {} };

})();
