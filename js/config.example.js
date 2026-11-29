/*
 * BeSafe configuration template.
 *
 * Copy this file to js/config.js and replace every value that starts with
 * "YOUR_". js/config.js is listed in .gitignore so your keys stay out of git.
 */
var CONFIG = {
  city: {
    name: 'Hadapsar, Pune',
    lat: 18.5089,
    lng: 73.9260,
    zoom: 14
  },

  firebase: {
    apiKey: 'YOUR_FIREBASE_API_KEY',
    authDomain: 'YOUR_PROJECT.firebaseapp.com',
    projectId: 'YOUR_PROJECT_ID',
    appId: 'YOUR_APP_ID'
  },

  emailjs: {
    publicKey: 'YOUR_EMAILJS_PUBLIC_KEY',
    serviceId: 'YOUR_EMAILJS_SERVICE_ID',
    templateId: 'YOUR_EMAILJS_TEMPLATE_ID'
  },

  helplines: {
    emergency: '112',
    womenHelpline: '181'
  },

  shareUpdateMinutes: 10,
  showDemoReports: true
};

window.BESAFE_CONFIG = {
  EMAILJS_PUBLIC_KEY: CONFIG.emailjs.publicKey,
  EMAILJS_SERVICE_ID: CONFIG.emailjs.serviceId,
  EMAILJS_TEMPLATE_ID: CONFIG.emailjs.templateId,
  FUNCTIONS_REGION: 'us-central1',
  MAP_CENTER: [CONFIG.city.lat, CONFIG.city.lng],
  MAP_ZOOM: CONFIG.city.zoom,
  SHARE_UPDATE_MINUTES: CONFIG.shareUpdateMinutes,
  SHOW_DEMO_REPORTS: CONFIG.showDemoReports
};
