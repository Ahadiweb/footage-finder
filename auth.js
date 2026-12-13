import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, collection } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, ADMIN_EMAIL } from "./config.js";

const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const keysRef = doc(db, "private", "keys");
let listeners = [];

function lock(message, signedIn) {
  $("app").hidden = true;
  $("bar").hidden = true;
  $("gate").hidden = false;
  $("gateText").textContent = message;
  $("signIn").hidden = signedIn;
  $("signOutGate").hidden = !signedIn;
  $("geminiKey").value = "";
  $("pixabayKey").value = "";
  $("unsplashKey").value = "";
}

async function unlock(isAdmin) {
  const keys = (await getDoc(keysRef)).data() || {};
  $("geminiKey").value = keys.gemini || "";
  $("pixabayKey").value = keys.pixabay || "";
  $("unsplashKey").value = keys.unsplash || "";
  $("keyFields").hidden = !isAdmin;
  $("adminPanel").hidden = !isAdmin;
  $("settings").open = isAdmin && !keys.gemini;
  $("gate").hidden = true;
  $("app").hidden = false;
  $("bar").hidden = false;
}

function showUsers(snapshot) {
  const rows = snapshot.docs.map(item => {
    const user = item.data();
    const approved = user.status === "approved";
    const row = document.createElement("div");
    const label = document.createElement("span");
    const button = document.createElement("button");
    row.className = "user";
    label.textContent = `${user.email} (${user.status})`;
    button.textContent = approved ? "Block" : "Approve";
    button.onclick = () => updateDoc(item.ref, { status: approved ? "blocked" : "approved" }).catch(e => alert(e.message));
    row.append(label, button);
    return row;
  });
  $("users").replaceChildren(...rows);
  const pending = snapshot.docs.filter(d => d.data().status === "pending").length;
  $("pendingCount").textContent = pending ? `${pending} waiting` : "";
}

const fail = error => lock("Error: " + error.message, true);

onAuthStateChanged(auth, async user => {
  listeners.forEach(stop => stop());
  listeners = [];
  if (!user) return lock("Private tool. Sign in to continue.", false);
  try {
    if (user.email === ADMIN_EMAIL && user.emailVerified) {
      await unlock(true);
      listeners.push(onSnapshot(collection(db, "users"), showUsers, fail));
      return;
    }
    const ref = doc(db, "users", user.uid);
    if (!(await getDoc(ref)).exists()) await setDoc(ref, { email: user.email, status: "pending" });
    listeners.push(onSnapshot(ref, snapshot => {
      if (snapshot.data()?.status === "approved") unlock(false).catch(fail);
      else lock("Waiting for admin approval.", true);
    }, fail));
  } catch (error) {
    fail(error);
  }
});

$("signIn").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(fail);
$("signOutGate").onclick = $("signOutApp").onclick = () => signOut(auth).then(() => location.reload());
$("saveKeys").onclick = async () => {
  try {
    await setDoc(keysRef, { gemini: $("geminiKey").value.trim(), pixabay: $("pixabayKey").value.trim(), unsplash: $("unsplashKey").value.trim() });
    $("status").textContent = "Keys saved";
  } catch (error) {
    $("status").textContent = "Error: " + error.message;
  }
};
