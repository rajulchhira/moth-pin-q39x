/**
 * desk399: uploads for Recording Submissions (creator CRM).
 *
 * The video goes up in small pieces, each stored on its own, so a dark screen or a dropped signal
 * loses at most the few pieces on the way. The server's own list of pieces says what is already up.
 * Once all are there the server joins them; if that fails it joins them again, and the phone does
 * not send the video a second time.
 *
 * Uses from app.js: mediaUrlForKey, mediaStaffHeaders, MEDIA_FAST_HOST, MEDIA_ON_PHONE and the
 * screen-on helpers.
 */
(function () {
  const MB = 1024 * 1024;
  const PART = 5 * MB; // what the server joins at a time; R2 needs at least 5MB
  const PIECE = MEDIA_ON_PHONE ? MB : 2.5 * MB; // PART must be a multiple of this
  const AT_ONCE = 3;

  function fail(message, code, status) {
    const err = new Error(message);
    err.code = code;
    if (status) err.status = status;
    return err;
  }
  const cancelled = () => fail("Media upload cancelled", "MEDIA_CANCELLED");

  let lastMove = 0; // any piece moved
  let lastShown = 0; // the screen came back on
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lastShown = Date.now(); });

  /** Wait, but go on at once when the screen or the network comes back. */
  function pause(ms, signal) {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        window.removeEventListener("online", done);
        document.removeEventListener("visibilitychange", shown);
        if (signal) signal.removeEventListener("abort", done);
        resolve();
      };
      const shown = () => { if (!document.hidden) done(); };
      const timer = setTimeout(done, ms);
      window.addEventListener("online", done);
      document.addEventListener("visibilitychange", shown);
      if (signal) signal.addEventListener("abort", done);
    });
  }

  /** Network trouble is retried for as long as the page is open; server errors `tries` times. */
  async function keepTrying(send, signal, tries) {
    let serverFails = 0;
    for (let wait = 1000; ; wait = Math.min(15000, wait * 2)) {
      if (signal && signal.aborted) throw cancelled();
      try {
        return await send();
      } catch (err) {
        if (signal && signal.aborted) throw cancelled();
        const status = Number(err && err.status) || 0;
        if (err.code === "MEDIA_FILE_GONE") throw err;
        if (status && status < 500 && status !== 408 && status !== 429) throw err;
        if (status >= 500 && (err.code === "media_missing" || ++serverFails >= (tries || 8))) throw err;
        await pause(wait, signal);
      }
    }
  }

  function request(method, url, headers, body, onProgress, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) { reject(cancelled()); return; }
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      Object.entries(headers).forEach(([k, v]) => { if (v != null && v !== "") xhr.setRequestHeader(k, String(v)); });
      /* A request can hang for ever after the phone slept or changed network. Drop it when nothing
         moves: 8s after waking up, else 30s, or 90s while other pieces still move. */
      let moved = Date.now();
      let woke = 0;
      let tick = Date.now();
      const watch = setInterval(() => {
        const now = Date.now();
        if (now - tick > 10000) woke = now; // timers stood still: the phone was asleep
        tick = now;
        const awake = Math.max(woke, lastShown);
        const limit = awake > moved ? 8000 : (now - lastMove < 15000 ? 90000 : 30000);
        if (now - Math.max(moved, awake) > limit) xhr.abort();
      }, 2000);
      const cancel = () => xhr.abort();
      const settle = (fn, value) => {
        clearInterval(watch);
        if (signal) signal.removeEventListener("abort", cancel);
        fn(value);
      };
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch { /* not ours */ }
        if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) { settle(resolve, data); return; }
        settle(reject, fail((data && data.error) || `Upload failed (${xhr.status})`, (data && data.code) || "MEDIA_UPLOAD",
          xhr.status >= 400 ? xhr.status : 0));
      };
      xhr.onerror = () => settle(reject, fail("Upload failed. Check the network and try again.", "MEDIA_NETWORK"));
      xhr.onabort = () => settle(reject, signal && signal.aborted ? cancelled() : fail("The connection stopped responding", "MEDIA_STALLED"));
      if (signal) signal.addEventListener("abort", cancel, { once: true });
      if (onProgress) {
        xhr.upload.onprogress = (e) => { moved = lastMove = Date.now(); onProgress(e.loaded); };
      }
      xhr.send(body);
    });
  }

  /* From India www is answered in Europe and pages.dev in Mumbai. Only a request that fails there and
     then works on www counts against the fast address; a dropped signal says nothing about it. Three
     in a row rest it for 5 minutes. */
  let fastBad = 0;
  let fastRestUntil = 0;
  function fastHost() {
    return /(^|\.)bizgarh\.com$/.test(location.hostname) && Date.now() > fastRestUntil ? MEDIA_FAST_HOST : "";
  }
  /** One sender per request: the fast address first, www right after a failure there, and so on. */
  function sender(method, path, headers, body, onProgress, token, signal) {
    let fastFailed = false;
    return async () => {
      const host = fastFailed ? "" : fastHost();
      const all = { ...headers, "X-Upload-Token": token };
      if (!host) Object.assign(all, mediaStaffHeaders(headers["Content-Type"]));
      try {
        const data = await request(method, host + path, all, body(), onProgress, signal);
        if (host) fastBad = 0;
        else if (fastFailed && ++fastBad >= 3) { fastBad = 0; fastRestUntil = Date.now() + 5 * 60000; }
        fastFailed = false;
        return data;
      } catch (err) {
        fastFailed = !!host;
        if (host) delete err.status; // a refusal there is not final: www decides
        throw err;
      }
    };
  }

  /** A phone can drop the picked file itself; the network is not to blame then. */
  async function readable(blob) {
    let timer;
    try {
      await Promise.race([
        new Response(blob.slice(0, 1)).arrayBuffer(),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error("timeout")), 10000); })
      ]);
      return true;
    } catch { return false; } finally { clearTimeout(timer); }
  }

  /** Run `work(item)` for all items, AT_ONCE at a time. The first failure stops the rest. */
  async function pool(items, signal, work) {
    const stop = new AbortController();
    const onCancel = () => stop.abort();
    if (signal) {
      if (signal.aborted) throw cancelled();
      signal.addEventListener("abort", onCancel, { once: true });
    }
    let next = 0;
    let failure = null;
    const run = async () => {
      while (next < items.length && !stop.signal.aborted) {
        try { await work(items[next++], stop.signal); } catch (err) {
          if (!failure) failure = err;
          stop.abort();
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, run));
    } finally {
      if (signal) signal.removeEventListener("abort", onCancel);
    }
    if (signal && signal.aborted) throw cancelled();
    if (failure) throw failure;
  }

  async function send(key, picked, onProgress, opts) {
    const signal = opts.signal || null;
    const size = picked.size;
    const piece = opts.pieceSize || PIECE;
    const url = mediaUrlForKey(key);
    const count = Math.ceil(size / piece);
    const sizeOf = (n) => Math.min(piece, size - n * piece);
    const json = { "Content-Type": "application/json" };
    const post = (action, body, tries) => keepTrying(() => request("POST", `${url}?action=${action}`,
      { ...mediaStaffHeaders("application/json"), ...json }, JSON.stringify(body), null, signal), signal, tries);

    let file = picked;
    let reopening = null;
    const checkFile = async () => {
      const seen = file;
      if (await readable(seen)) return;
      if (file !== seen) return; // another piece already opened the saved copy
      reopening = reopening || (async () => {
        const again = opts.reopen ? await opts.reopen().catch(() => null) : null;
        if (!again || again.size !== size || !(await readable(again))) {
          throw fail("The phone can no longer read this video. Please choose it again.", "MEDIA_FILE_GONE");
        }
        file = again;
      })().finally(() => { reopening = null; });
      await reopening;
    };

    let best = 0;
    let lastErr = null;
    for (let round = 0; round < 4; round += 1) {
      const st = await post("pieces-start", { size });
      if (st.done) { onProgress(1); return { key, src: url }; }
      const token = st.uploadToken;
      const sent = new Array(count).fill(0);
      (st.have || []).forEach(([n, bytes]) => { if (n < count && bytes === sizeOf(n)) sent[n] = bytes; });
      const missing = sent.map((_, n) => n).filter((n) => !sent[n]);
      const report = () => {
        // Never back (a piece sent again restarts), and 100% only once every piece is up.
        best = Math.max(best, Math.min(0.999, sent.reduce((a, b) => a + b, 0) / size));
        onProgress(best);
      };
      report();
      await pool(missing, signal, async (n, sig) => {
        const go = sender("PUT", `${url}?action=piece`, { "Content-Type": "application/octet-stream", "X-Upload-Piece": n },
          () => file.slice(n * piece, n * piece + sizeOf(n)),
          (loaded) => { sent[n] = Math.min(loaded, sizeOf(n)); report(); }, token, sig);
        await keepTrying(async () => {
          try {
            const data = await go();
            if (data.size !== sizeOf(n)) throw fail("The video did not arrive completely", "MEDIA_SHORT");
          } catch (err) {
            sent[n] = 0;
            if (!err.status && err.code !== "MEDIA_CANCELLED") await checkFile();
            throw err;
          }
        }, sig);
        sent[n] = sizeOf(n);
        report();
      });

      onProgress(1); // everything is on the server; the rest is joining
      try {
        const { uploadId } = await post("multipart-init", { contentType: picked.type || "video/mp4" });
        const perPart = PART / piece;
        const parts = Array.from({ length: Math.ceil(count / perPart) }, (_, i) => ({ partNumber: i + 1, etag: "" }));
        await pool(parts, signal, async (part, sig) => {
          const from = (part.partNumber - 1) * perPart;
          const to = Math.min(count, from + perPart);
          const body = JSON.stringify({ uploadId, partNumber: part.partNumber, from, to, size: Math.min(size, to * piece) - from * piece });
          part.etag = (await keepTrying(sender("POST", `${url}?action=pieces-join`, json, () => body, null, token, sig), sig)).etag;
        });
        await post("multipart-complete", { uploadId, parts, size, pieces: true }, 2);
        return { key, src: url };
      } catch (err) {
        // Signed out or not allowed: joining again would not help. Anything else: look again and rejoin.
        if ((signal && signal.aborted) || err.status === 401 || err.status === 403 || err.code === "media_missing") throw err;
        lastErr = err;
      }
    }
    throw lastErr;
  }

  /**
   * Upload one recording. opts: signal (cancel), pieceSize (of an earlier try), reopen() (the copy
   * saved on the phone, used when the picked file can't be read any more).
   */
  async function putRecording(key, file, onProgress, opts) {
    mediaUploadsRunning += 1;
    keepMediaScreenOn();
    keepMediaPageAwake();
    try {
      return await send(key, file, onProgress, opts || {});
    } catch (err) {
      if (opts && opts.signal && opts.signal.aborted) {
        fetch(mediaUrlForKey(key) + "?action=pieces-drop", {
          method: "POST", credentials: "same-origin", keepalive: true, headers: mediaStaffHeaders("application/json"), body: "{}"
        }).catch(() => {});
      }
      throw err;
    } finally {
      mediaUploadsRunning -= 1;
      setTimeout(() => {
        if (mediaUploadsRunning) return;
        if (mediaAudio) mediaAudio.pause();
        if (!mediaWakeLock) return;
        mediaWakeLock.release().catch(() => {});
        mediaWakeLock = null;
      }, 3000);
    }
  }

  window.RecordingUpload = { put: putRecording, PIECE };
})();
/* cache-bust desk399 */
