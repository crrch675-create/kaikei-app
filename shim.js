'use strict';
// 静的な画面で、google.script.run と同じ書き方を使えるようにする（本人確認は Googleログイン）。

/** send(関数名, 引数の配列) → Promise を、google.script.run の形にする。 */
function createRunner(send) {
  function make(ok, ng) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return make(f, ng); };
        if (name === 'withFailureHandler') return function (f) { return make(ok, f); };
        return function () {
          send(name, Array.prototype.slice.call(arguments)).then(
            function (result) { if (ok) ok(result); },
            function (err) { if (ng) ng(err); else console.error(err); }
          );
        };
      },
    });
  }
  return make(null, null);
}

if (typeof module !== 'undefined') module.exports = { createRunner };

if (typeof window !== 'undefined') (function () {
  var TOKEN_KEY = 'kaikei-id-token';
  var waiting = null;

  function expOf(token) {
    try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp; } catch (e) { return 0; }
  }
  function saved() {
    var t = localStorage.getItem(TOKEN_KEY);
    return t && expOf(t) > Date.now() / 1000 + 60 ? t : null;
  }
  function loadGsi() {
    return new Promise(function (resolve, reject) {
      if (window.google && window.google.accounts) return resolve();
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Googleログインを読み込めません。通信を確認してください。')); };
      document.head.appendChild(s);
    });
  }
  function signIn() {
    if (waiting) return waiting;
    waiting = loadGsi().then(function () {
      return new Promise(function (resolve) {
        var box = document.createElement('div');
        box.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:9999;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;';
        var label = document.createElement('p'); label.textContent = 'Googleアカウントでログインしてください';
        var btn = document.createElement('div');
        box.appendChild(label); box.appendChild(btn); document.body.appendChild(box);
        google.accounts.id.initialize({
          client_id: window.KAIKEI_CONFIG.clientId,
          auto_select: true,
          callback: function (res) { localStorage.setItem(TOKEN_KEY, res.credential); box.remove(); waiting = null; resolve(res.credential); },
        });
        google.accounts.id.renderButton(btn, { theme: 'outline', size: 'large' });
        google.accounts.id.prompt();
      });
    }, function (e) { waiting = null; throw e; });
    return waiting;
  }
  function send(fn, args, retried) {
    var token = saved();
    return (token ? Promise.resolve(token) : signIn()).then(function (t) {
      // Content-Type を付けない（text/plain になり、事前確認の通信が起きない。Apps Script は事前確認に応えられない）。
      return fetch(window.KAIKEI_CONFIG.apiUrl, { method: 'POST', body: JSON.stringify({ idToken: t, fn: fn, args: args }) })
        .then(function (res) { return res.json(); });
    }).then(function (body) {
      if (body.ok) return body.result;
      if (body.code === 'auth') {
        localStorage.removeItem(TOKEN_KEY);
        if (!retried) return send(fn, args, true);
      }
      throw new Error(body.message || '処理できませんでした');
    });
  }

  window.google = window.google || {};
  window.google.script = { run: createRunner(function (fn, args) { return send(fn, args, false); }) };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
