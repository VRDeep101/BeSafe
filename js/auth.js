/*
 * BeSafe - auth.js
 * Firebase email and password authentication with guest access.
 */
(function () {
  'use strict';

  var auth = null;
  var initialized = false;
  var listenerBound = false;
  var buttonHandlersBound = false;
  var currentUser = null;
  var listeners = [];

  function isPlaceholder(value) {
    try {
      return typeof value !== 'string' || value.trim() === '' || value.indexOf('YOUR_') === 0;
    } catch (e) {
      throw new Error('Firebase sign-in configuration could not be checked.');
    }
  }

  function isConfigured() {
    try {
      var config = window.CONFIG && window.CONFIG.firebase;
      return Boolean(config && !isPlaceholder(config.apiKey) &&
        !isPlaceholder(config.authDomain) && !isPlaceholder(config.projectId) &&
        !isPlaceholder(config.appId));
    } catch (e) {
      return false;
    }
  }

  function setStatus(message) {
    try {
      var status = document.getElementById('auth-status');
      if (status) status.textContent = message || '';
    } catch (e) {
      throw new Error('The sign-in status could not be displayed.');
    }
  }

  function renderUser(user) {
    try {
      var signedIn = Boolean(user && !user.isAnonymous);
      var profileName = document.getElementById('profile-name');
      var signInForm = document.getElementById('auth-signin-form');
      var signUpForm = document.getElementById('auth-signup-form');
      var signOutButton = document.getElementById('btn-signout');
      var message = document.getElementById('auth-message');
      if (profileName) profileName.textContent = signedIn && user.email ? user.email : 'Guest';
      if (signInForm) signInForm.hidden = signedIn;
      if (signUpForm) signUpForm.hidden = signedIn;
      if (signOutButton) signOutButton.hidden = !signedIn;
      if (message) {
        message.textContent = !isConfigured()
          ? 'Sign-in is not configured'
          : signedIn ? 'Signed in. Your account contacts are stored securely.' :
            'Guest access is available without signing in.';
      }
    } catch (e) {
      setStatus('The profile could not be updated.');
    }
  }

  function notifyListeners(user) {
    try {
      currentUser = user || null;
      renderUser(currentUser);
      listeners.slice().forEach(function (callback) {
        try {
          callback(currentUser);
        } catch (e) {
          setStatus('A sign-in update could not be applied.');
        }
      });
    } catch (e) {
      setStatus('The sign-in status could not be updated.');
    }
  }

  function firebaseError(error, action) {
    try {
      var code = error && error.code;
      var messages = {
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/weak-password': 'Password should be at least 6 characters.',
        'auth/email-already-in-use': 'Email already in use.',
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/wrong-password': 'Wrong password.',
        'auth/user-not-found': 'No account was found for this email.',
        'auth/network-request-failed': 'Check your internet connection and try again.',
        'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.'
      };
      if (messages[code]) return messages[code];
      if (error && typeof error.message === 'string' && error.message) return error.message;
      return action + ' could not be completed. Check your details and try again.';
    } catch (e) {
      return action + ' could not be completed.';
    }
  }

  function validateCredentials(email, password) {
    try {
      var cleanEmail = String(email || '').trim();
      var cleanPassword = String(password || '');
      if (!window.Validate || !window.Validate.validateEmail(cleanEmail)) {
        throw new Error('Enter a valid email address.');
      }
      if (cleanPassword.length < 6) {
        throw new Error('Password should be at least 6 characters.');
      }
      return { email: cleanEmail, password: cleanPassword };
    } catch (e) {
      throw new Error(e.message || 'Enter a valid email address and password.');
    }
  }

  function readCredentials(prefix) {
    try {
      var email = document.getElementById(prefix + '-email');
      var password = document.getElementById(prefix + '-password');
      if (!email || !password) throw new Error('Enter your email and password.');
      return validateCredentials(email.value, password.value);
    } catch (e) {
      throw new Error(e.message || 'Enter your email and password.');
    }
  }

  async function signIn(email, password) {
    try {
      if (!init()) throw new Error('Sign-in is not configured');
      var values;
      if (typeof email === 'string' || typeof password === 'string') {
        values = validateCredentials(email, password);
      } else {
        values = readCredentials('auth-signin');
      }
      setStatus('Signing in...');
      var result = await auth.signInWithEmailAndPassword(values.email, values.password);
      setStatus('Signed in.');
      return result;
    } catch (e) {
      var message = e.message === 'Sign-in is not configured'
        ? e.message
        : firebaseError(e, 'Sign-in');
      setStatus(message);
      throw new Error(message);
    }
  }

  async function signUp(email, password) {
    try {
      if (!init()) throw new Error('Sign-in is not configured');
      var values;
      if (typeof email === 'string' || typeof password === 'string') {
        values = validateCredentials(email, password);
      } else {
        values = readCredentials('auth-signup');
      }
      setStatus('Creating your account...');
      var result = await auth.createUserWithEmailAndPassword(values.email, values.password);
      setStatus('Account created.');
      return result;
    } catch (e) {
      var message = e.message === 'Sign-in is not configured'
        ? e.message
        : firebaseError(e, 'Account creation');
      setStatus(message);
      throw new Error(message);
    }
  }

  async function signOut() {
    try {
      if (!auth && !init()) throw new Error('Sign-in is not configured');
      if (!auth) throw new Error('Sign-in is not configured');
      await auth.signOut();
      setStatus('You are signed out. Guest access remains available.');
    } catch (e) {
      var message = e.message === 'Sign-in is not configured'
        ? e.message
        : firebaseError(e, 'Sign-out');
      setStatus(message);
      throw new Error(message);
    }
  }

  function onChange(callback) {
    try {
      if (typeof callback !== 'function') {
        throw new Error('A sign-in change callback is required.');
      }
      listeners.push(callback);
      callback(currentUser);
      return function () {
        try {
          listeners = listeners.filter(function (listener) { return listener !== callback; });
        } catch (e) {
          throw new Error('The sign-in listener could not be removed.');
        }
      };
    } catch (e) {
      throw new Error('Sign-in status updates could not be started.');
    }
  }

  function bindForms() {
    try {
      if (buttonHandlersBound) return;
      var signInForm = document.getElementById('auth-signin-form');
      var signUpForm = document.getElementById('auth-signup-form');
      var signOutButton = document.getElementById('btn-signout');
      if (signInForm) {
        signInForm.addEventListener('submit', function (event) {
          event.preventDefault();
          signIn().catch(function () {});
        });
      }
      if (signUpForm) {
        signUpForm.addEventListener('submit', function (event) {
          event.preventDefault();
          signUp().catch(function () {});
        });
      }
      if (signOutButton) {
        signOutButton.addEventListener('click', function () {
          signOut().catch(function () {});
        });
      }
      buttonHandlersBound = true;
    } catch (e) {
      throw new Error('Sign-in controls could not be connected.');
    }
  }

  function init() {
    try {
      bindForms();
      if (initialized) return true;
      if (!isConfigured()) {
        notifyListeners(null);
        setStatus('Sign-in is not configured');
        return false;
      }
      if (!window.firebase || typeof window.firebase.auth !== 'function') {
        throw new Error('Firebase Authentication SDK did not load.');
      }
      var app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(window.CONFIG.firebase);
      auth = app.auth();
      initialized = true;
      if (!listenerBound) {
        listenerBound = true;
        auth.onAuthStateChanged(function (user) {
          notifyListeners(user || null);
        }, function () {
          setStatus('Sign-in status could not be loaded.');
        });
      }
      return true;
    } catch (e) {
      initialized = false;
      renderUser(null);
      setStatus('Sign-in could not start. Check the Firebase configuration and SDK.');
      return false;
    }
  }

  window.Auth = {
    init: init,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    onChange: onChange,
    isConfigured: isConfigured
  };
  Object.defineProperty(window.Auth, 'currentUser', {
    enumerable: true,
    get: function () {
      try {
        return auth && auth.currentUser ? auth.currentUser : currentUser;
      } catch (e) {
        return null;
      }
    }
  });
})();
