/* RUBIX TENNIS — Google sign-in inside the Android/iPhone app.
 * Add this file next to index.html and load it right AFTER firebase-auth-compat.js:
 *   <script src="rubix-app-login.js"></script>
 * In a normal browser it does nothing. Inside the app, Google pop-ups and redirects
 * can't work, so it uses the phone's own Google account picker instead and then
 * signs in to Firebase with that account — the rest of your code doesn't change.
 */
(function () {
  var C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return;
  if (!window.firebase || !firebase.auth || !firebase.auth.Auth) return;

  var FA = C.registerPlugin('FirebaseAuthentication');
  var P = firebase.auth.Auth.prototype;
  var origPopup = P.signInWithPopup, origRedirect = P.signInWithRedirect, origSignOut = P.signOut;

  function isGoogle(provider) { return provider && provider.providerId === 'google.com'; }

  function nativeGoogle(auth) {
    return FA.signInWithGoogle({ skipNativeAuth: true }).then(function (r) {
      var token = r && r.credential && r.credential.idToken;
      if (!token) { var e = new Error('Google sign-in was cancelled.'); e.code = 'auth/popup-closed-by-user'; throw e; }
      return auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(token));
    });
  }

  P.signInWithPopup = function (provider) {
    return isGoogle(provider) ? nativeGoogle(this) : origPopup.apply(this, arguments);
  };
  P.signInWithRedirect = function (provider) {
    return isGoogle(provider) ? nativeGoogle(this).then(function () {}) : origRedirect.apply(this, arguments);
  };
  P.signOut = function () {
    FA.signOut().catch(function () {});            // forget the phone's chosen account too
    return origSignOut.apply(this, arguments);
  };
  window.RUBIX_IN_APP = true;
})();
