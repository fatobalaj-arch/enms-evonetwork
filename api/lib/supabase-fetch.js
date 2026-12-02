function supabaseFetch(timeoutMs, fetchImpl = (input, init) => fetch(input, init)) {
  return async (input, init = {}) => {
    const method = String(init.method || "GET").toUpperCase();
    const retryable = (method === "GET" || method === "HEAD") && !init.signal;
    let attempts = 0;
    while (true) {
      try {
        return await fetchImpl(input, {
          ...init,
          signal: init.signal || AbortSignal.timeout(timeoutMs)
        });
      } catch (error) {
        const transientNetworkFailure = error?.name === "TypeError" && /fetch failed/i.test(String(error?.message || ""));
        if (!retryable || !transientNetworkFailure || attempts >= 1) throw error;
        attempts += 1;
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
  };
}

module.exports = supabaseFetch;
