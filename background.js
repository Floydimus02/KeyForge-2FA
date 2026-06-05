// background.js
// Enforces auto-lock. The popup arms an alarm at unlock time; when it fires,
// the cached session key is wiped from in-memory session storage, forcing a
// fresh master-password unlock on the next popup open.

const api = (typeof browser !== "undefined") ? browser : chrome;
const ALARM = "keyforge-autolock";

api.runtime.onMessage.addListener((message) => {
  if (!message) return;
  if (message.type === "ARM_LOCK" && message.lockAt) {
    api.alarms.create(ALARM, { when: message.lockAt });
  } else if (message.type === "DISARM_LOCK") {
    api.alarms.clear(ALARM);
  }
});

api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM && api.storage.session) {
    api.storage.session.remove(["sessionKey", "lockAt"]);
  }
});
