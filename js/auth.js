/*
 * BeSafe - auth.js
 * Optional Firebase email and password authentication.
 */
(function () {
  'use strict';

  var auth = null;
  var initialized = false;
  var listenersBound = false;
  var BeSafe = (window.BeSafe = window.BeSafe || {});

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
      throw new Error('Firebase sign-in configuration could not be checked.');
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
      var name = document.getElementById('profile-name');
      var form = document.getElementById('auth-form');
      var signOutButton = document.getElementById('btn-signout');
      var message = document.getElementById('auth-message');
      if (name) name.textContent = user && user.email ? user.email : 'Guest';
      if (form) form.hidden = Boolean(user);
      if (signOutButton) signOutButton.hidden = !user;
      if (message && isConfigured()) {
        message.textContent = user ? 'Signed in.' : 'Guest access is available without signing in.';
      }
    } catch (e) {
      throw new Error('The profile could not be updated.');
    }
  }

  function errorMessage(error, action) {
    try {
      var code = error && error.code;
      if (code === 'auth/invalid-email') return 'Enter a valid email address.';
      if (code === 'auth/weak-password') return 'Password should be at least 6 characters.';
      if (code === 'auth/email-already-in-use') return 'Email already in use.';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' ||
          code === 'auth/user-not-found') return 'Email or password is incorrect.';
      if (code === 'auth/network-request-failed') return 'Sign-in could not connect. Check your internet connection.';
      if (error && typeof error.message === 'string' && error.message) return error.message;
      return action + ' could not be completed. Check the email and password, then try again.';
    } catch (e) {
      return 'Sign-in could not be completed.';
    }
  }

  function credentials(email, password) {
    try {
      return {
        email: String(email || document.getElementById('auth-email').value || '').trim(),
        password: String(password || document.getElementById('auth-password').value || '')
      };
    } catch (e) {
      throw new Error('Enter your email and password.');
    }
  }

  function validatedCredentials(email, password) {
    try {
      var values = credentials(email, password);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) {
        throw new Error('Enter a valid email address.');
      }
      if (values.password.length < 6) {
        throw new Error('Password should be at least 6 characters.');
      }
      return values;
    } catch (e) {
      throw e;
    }
  }

  async function signIn(email, password) {
    try {
      if (!auth && !init()) throw new Error('Sign-in is not configured.');
      var values = validatedCredentials(email, password);
      setStatus('');
      return await window.firebase.auth().signInWithEmailAndPassword(values.email, values.password);
    } catch (e) {
      var message = e.message === 'Sign-in is not configured.' ||
        e.message === 'Enter a valid email address.' ||
        e.message === 'Password should be at least 6 characters.'
        ? e.message
        : errorMessage(e, 'Sign-in');
      setStatus(message);
      throw new Error(message);
    }
  }

  async function signUp(email, password) {
    try {
      if (!auth && !init()) throw new Error('Sign-in is not configured.');
      var values = validatedCredentials(email, password);
      setStatus('');
      return await window.firebase.auth().createUserWithEmailAndPassword(values.email, values.password);
    } catch (e) {
      var message = e.message === 'Sign-in is not configured.' ||
        e.message === 'Enter a valid email address.' ||
        e.message === 'Password should be at least 6 characters.'
        ? e.message
        : errorMessage(e, 'Account creation');
      setStatus(message);
      throw new Error(message);
    }
  }

  async function signOut() {
    try {
      if (!auth && !init()) throw new Error('Sign-in is not configured.');
      await window.firebase.auth().signOut();
      setStatus('You are signed out. Guest access remains available.');
    } catch (e) {
      var message = e.message === 'Sign-in is not configured.'
        ? e.message
        : 'Sign-out could not be completed. Try again.';
      setStatus(message);
      throw new Error(message);
    }
  }

  function onChange(callback) {
    try {
      if (typeof callback !== 'function') throw new Error('A sign-in change callback is required.');
      if (!auth) {
        renderUser(null);
        callback(null);
        return function () {};
      }
      return auth.onAuthStateChanged(function (user) {
        try {
          renderUser(user);
          callback(user || null);
        } catch (e) {
          setStatus('The sign-in status could not be updated.');
        }
      }, function () {
        renderUser(null);
        setStatus('The sign-in status could not be loaded.');
      });
    } catch (e) {
      throw new Error('Sign-in status updates could not be started.');
    }
  }

  function bindButtons() {
    try {
      if (listenersBound) return;
      var signUpButton = document.getElementById('btn-signup');
      var signOutButton = document.getElementById('btn-signout');
      var form = document.getElementById('auth-form');
      if (form) {
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          signIn().catch(function () {});
        });
      } else {
        var signInButton = document.getElementById('btn-signin');
        if (signInButton) signInButton.addEventListener('click', function () {
          signIn().catch(function () {});
        });
      }
      if (signUpButton) signUpButton.addEventListener('click', function () {
        signUp().catch(function () {});
      });
      if (signOutButton) signOutButton.addEventListener('click', function () {
        signOut().catch(function () {});
      });
      listenersBound = true;
    } catch (e) {
      throw new Error('Sign-in controls could not be connected.');
    }
  }

  function init() {
    try {
      bindButtons();
      if (initialized) return true;
      if (!isConfigured()) {
        var message = document.getElementById('auth-message');
        if (message) message.textContent = 'Sign-in is not configured';
        renderUser(null);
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
      onChange(function () {});
      return true;
    } catch (e) {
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
})();
