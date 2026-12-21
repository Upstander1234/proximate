/* Loaded before app.js when Spaced Lab runs inside Proximate (copied into
   proximate/public/spacedlab/ by proximate/scripts/sync-spacedlab.mjs).
   Hands the app Proximate's storage, preset decks and report form through
   the same window.api interface the Electron build uses. */
(function () {
  var P = null;
  try { P = window.parent && window.parent !== window ? window.parent.__SL_BRIDGE : null; } catch (e) { P = null; }
  if (!P) return;
  window.__SL_DB = P.dbName;
  window.__SL_NOSEED = true;
  window.__SL_EMBED = true;
  window.api = {
    store: {
      load: function () { return P.load(); },
      save: function (json) { return P.save(json); },
      putMedia: function (name, data) { return P.putMedia(name, data); },
      getMedia: function (name) { return P.getMedia(name); }
    },
    afterLoad: function (state) { return P.afterLoad(state); },
    reportCard: function (card) { return P.reportCard(card); }
  };
})();
