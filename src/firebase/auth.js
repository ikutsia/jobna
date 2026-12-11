import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  onAuthStateChanged,
  onIdTokenChanged,
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { auth, db } from "./config";

// Chrome Web Store ID of the Jobna extension (LinkedIn lead capture).
// Set REACT_APP_EXTENSION_ID only to point a dev build at a different copy.
const EXTENSION_ID =
  process.env.REACT_APP_EXTENSION_ID || "ogdciaclgeoomemcfmfhjdonkmmhhaei";

/**
 * Send one message straight to the Jobna extension.
 *
 * Chrome delivers it only to the extension with EXTENSION_ID, and only when
 * that extension lists this site in externally_connectable. The token is
 * never put on the page (no window.postMessage), so other extensions running
 * on jobna.app cannot read it from there.
 */
const sendToExtension = (message) =>
  new Promise((resolve) => {
    const runtime = typeof window !== "undefined" ? window.chrome?.runtime : null;
    if (!runtime?.sendMessage) {
      // Extension not installed, or installed after this page loaded
      // (the extension then asks the user to refresh this page).
      resolve(null);
      return;
    }
    try {
      runtime.sendMessage(EXTENSION_ID, message, (response) => {
        if (runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response || null);
      });
    } catch (error) {
      resolve(null);
    }
  });

/**
 * Give the Jobna extension the signed-in user's uid and a current Firebase ID
 * token, or tell it to forget them when nobody is signed in.
 */
export const syncAuthUserToExtension = async (user) => {
  try {
    if (typeof window === "undefined") {
      return;
    }

    if (!user) {
      await sendToExtension({ action: "CLEAR_AUTH_USER" });
      return;
    }

    let idToken = null;
    try {
      // Returns the cached token, or a fresh one if it is about to expire.
      idToken = await user.getIdToken();
    } catch (tokenError) {
      console.log("Could not get Firebase ID token:", tokenError.message);
    }

    if (!idToken) {
      return;
    }

    const response = await sendToExtension({
      action: "SET_AUTH_USER",
      userId: user.uid,
      idToken,
    });

    if (response?.success) {
      console.log("Jobna extension connected for UID:", user.uid);
    }
  } catch (error) {
    console.log("Could not sync auth to Chrome extension:", error.message);
  }
};

// Fires on sign-in, sign-out, page load with a saved session, and every time
// Firebase renews the ID token (about hourly), so the extension never keeps
// an expired token while jobna.app is open.
onIdTokenChanged(auth, (user) => {
  syncAuthUserToExtension(user);
});

if (typeof window !== "undefined") {
  // Re-send when the user comes back to a jobna.app tab, e.g. after the
  // extension cleared an expired token.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      syncAuthUserToExtension(auth.currentUser);
    }
  });

  // The extension's bridge script asks for a sync after it is updated.
  // The request carries no data; the reply goes over the direct channel.
  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const data = event.data;
    if (data?.source === "jobna-extension" && data.action === "REQUEST_AUTH_SYNC") {
      syncAuthUserToExtension(auth.currentUser);
    }
  });
}

// User registration with profile creation
export const registerUser = async (email, password, userData) => {
  try {
    // Create user account
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );
    const user = userCredential.user;

    // Create user profile in Firestore
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      email: user.email,
      firstName: userData.firstName,
      lastName: userData.lastName,
      jobTitle: userData.jobTitle || "",
      experience: userData.experience || "",
      country: userData.country || "",
      yearOfBirth: userData.yearOfBirth || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      agreeToTerms: userData.agreeToTerms,
      lastTicketNumber: 0,
    });

    // Update display name
    await updateProfile(user, {
      displayName: `${userData.firstName} ${userData.lastName}`,
    });

    // Send email verification (optional)
    await sendEmailVerification(user);

    return { success: true, user };
  } catch (error) {
    console.error("Registration error:", error);
    return {
      success: false,
      error: error.message,
      errorCode: error.code,
    };
  }
};

// User login
export const loginUser = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    return { success: true, user: userCredential.user };
  } catch (error) {
    console.error("Login error:", error);
    return {
      success: false,
      error: error.message,
      errorCode: error.code,
    };
  }
};

// User logout
export const logoutUser = async () => {
  try {
    await signOut(auth);
    return { success: true };
  } catch (error) {
    console.error("Logout error:", error);
    return {
      success: false,
      error: error.message,
    };
  }
};

// Password reset
export const resetPassword = async (email) => {
  try {
    await sendPasswordResetEmail(auth, email);
    return { success: true };
  } catch (error) {
    console.error("Password reset error:", error);
    return {
      success: false,
      error: error.message,
      errorCode: error.code,
    };
  }
};

// Get user profile from Firestore
export const getUserProfile = async (uid) => {
  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    if (userDoc.exists()) {
      return { success: true, profile: userDoc.data() };
    } else {
      return { success: false, error: "User profile not found" };
    }
  } catch (error) {
    console.error("Get profile error:", error);
    return {
      success: false,
      error: error.message,
    };
  }
};

// Update user profile
export const updateUserProfile = async (uid, updates) => {
  try {
    await setDoc(
      doc(db, "users", uid),
      {
        ...updates,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return { success: true };
  } catch (error) {
    console.error("Update profile error:", error);
    return {
      success: false,
      error: error.message,
    };
  }
};

// Auth state observer
export const onAuthStateChange = (callback) => {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
};

// Get current user
export const getCurrentUser = () => {
  return auth.currentUser;
};
