/*
 * BeSafe configuration.
 *
 * Replace every value that starts with "YOUR_" with your own keys.
 * This file is listed in .gitignore so real keys stay out of git.
 */
var CONFIG = {
  city: {
    name: 'Hadapsar, Pune',
    lat: 18.5089,
    lng: 73.9260,
    zoom: 14
  },

  firebase: {
    apiKey: 'AIzaSyDngtOqeKJ_vhSBZq4CDKurCwDHFIqzBos',
    authDomain: 'besafe-4ab44.firebaseapp.com',
    projectId: 'besafe-4ab44',
    appId: '1:147679718522:web:d6beec9b838163abb81fc3'
  },

  emailjs: {
    publicKey: '5XB_RPrAub4EPK3-I',
    serviceId: 'service_6pqvuha',
    templateId: 'template_sh6ncjd'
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
