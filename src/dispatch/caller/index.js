// caller/: the person on the phone. STAND-IN: a few keyword answers from the truth. Replace this
// file, keeping the contract: attachCaller(dispatch, { rng }) ->
// { suggestions(callId) -> [string], say(callId, text, t) -> reply or null, step(t), dispose() }.
// Every line goes through dispatch.line(), and what the taker learns through dispatch.heard().
export function attachCaller(dispatch) {
  return {
    suggestions: () => ["What is the address of the emergency?", "Tell me exactly what happened.", "Is he awake?", "Is he breathing normally?"],
    say(callId, text, t) {
      const truth = dispatch.truth(callId), c = dispatch.call(callId);
      if (!truth || c?.state !== "active") return null;
      dispatch.line(callId, "dispatcher", text, t);
      const q = text.toLowerCase();
      const [reply, learned] = /where|address/.test(q) ? [`${dispatch.placeOf(truth.at).name}.`, { address: truth.at }]
        : /happen/.test(q) ? ["My friend took something and he won't wake up.", { type: truth.type, complaint: "will not wake up" }]
        : /awake|conscious/.test(q) ? ["No. He's not waking up.", { conscious: "no" }]
        : /breath/.test(q) ? ["He's breathing, but it's really slow and weird.", { breathing: "slow" }]
        : ["I don't know!", null];
      dispatch.line(callId, "caller", reply, t);
      if (learned) dispatch.heard(callId, learned, t);
      return reply;
    },
    step() {},
    dispose() {},
  };
}
