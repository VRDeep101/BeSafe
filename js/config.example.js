/*
 * BeSafe configuration template.
 *
 * Copy this file to js/config.js and replace every value that starts with
 * "YOUR_". js/config.js is listed in .gitignore so your keys stay out of git.
 *
 * If js/config.js is missing, the app still runs with these defaults.
 * Email alerts stay off until real EmailJS values are set; SMS still works.
 */
window.BESAFE_CONFIG = {
  /* EmailJS: Account > General > Public Key */
  EMAILJS_PUBLIC_KEY: 'YOUR_EMAILJS_PUBLIC_KEY',
  /* EmailJS: Email Services > Service ID */
  EMAILJS_SERVICE_ID: 'YOUR_EMAILJS_SERVICE_ID',
  /* EmailJS: Email Templates > Template ID */
  EMAILJS_TEMPLATE_ID: 'YOUR_EMAILJS_TEMPLATE_ID',

  /* Map start position [latitude, longitude] and zoom. Default: New Delhi. */
  MAP_CENTER: [28.6315, 77.2167],
  MAP_ZOOM: 14,

  /* Minutes between email updates during a timed location share. */
  SHARE_UPDATE_MINUTES: 10,

  /* Show the 10 demo reports from js/seed.js on first run. Users can toggle this. */
  SHOW_DEMO_REPORTS: true
};
