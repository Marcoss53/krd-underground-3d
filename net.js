// KRD Underground 3D — Real-time 2-Player Online Multiplayer (MQTT-over-WSS)

const TOPIC_PREFIX = "krd-underground3d-byc/v1/room";
const BROKERS = [
  { name: "EMQX", url: "wss://broker.emqx.io:8084/mqtt" },
  { name: "HiveMQ", url: "wss://broker.hivemq.com:8884/mqtt" },
];

export class KRDNet {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.client = null;
    this.roomCode = null;
    this.isHost = false;
    this.clientId = "krd3d_" + Math.random().toString(36).slice(2, 9) + "_" + Date.now().toString(36);
    this.brokerIdx = 0;
    this.connected = false;
    this.brokerName = "";
    this.heartbeatTimer = null;
    this.pruneTimer = null;
    this.connectTimeout = null;
    this.myPresence = null;
    this.opponent = null;
    this.closing = false;
  }

  static generateCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  static normalizeCode(raw) {
    return String(raw || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
  }

  static getRoomFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("oda");
      return code ? KRDNet.normalizeCode(code) : null;
    } catch {
      return null;
    }
  }

  static buildShareUrl(roomCode) {
    const u = new URL(window.location.href);
    u.searchParams.set("oda", roomCode);
    return u.toString();
  }

  join(roomCode, isHost, initialPresence) {
    this.leave();
    this.closing = false;
    this.roomCode = KRDNet.normalizeCode(roomCode);
    this.isHost = !!isHost;
    this.myPresence = {
      id: this.clientId,
      isHost: this.isHost,
      ...initialPresence,
      ts: Date.now(),
    };
    this.opponent = null;
    this.brokerIdx = 0;
    this._connectCurrentBroker();
  }

  _topic(sub) {
    return TOPIC_PREFIX + "/" + this.roomCode + "/" + sub;
  }

  _connectCurrentBroker() {
    if (this.closing || !this.roomCode) return;
    if (typeof window.mqtt === "undefined") {
      this.cb.onStatus?.("error", "MQTT kütüphanesi yüklenemedi");
      return;
    }

    const broker = BROKERS[this.brokerIdx % BROKERS.length];
    this.cb.onStatus?.("connecting", "Bağlanıyor (" + broker.name + ")...");

    const presenceTopic = this._topic("presence/" + this.clientId);

    try {
      const client = window.mqtt.connect(broker.url, {
        clientId: this.clientId + "_" + Math.floor(Math.random() * 999),
        clean: true,
        connectTimeout: 5500,
        reconnectPeriod: 2500,
        keepalive: 25,
        will: {
          topic: presenceTopic,
          payload: "",
          qos: 0,
          retain: true,
        },
      });

      this.client = client;

      clearTimeout(this.connectTimeout);
      this.connectTimeout = setTimeout(() => {
        if (!this.connected && this.client === client && !this.closing) {
          try { client.end(true); } catch {}
          this.brokerIdx = (this.brokerIdx + 1) % BROKERS.length;
          this._connectCurrentBroker();
        }
      }, 6000);

      client.on("connect", () => {
        if (this.client !== client || this.closing) return;
        clearTimeout(this.connectTimeout);
        this.connected = true;
        this.brokerName = broker.name;
        this.cb.onStatus?.("online", "Bağlı · " + broker.name);

        client.subscribe([
          this._topic("presence/+"),
          this._topic("events"),
          this._topic("state/+"),
        ], { qos: 0 });

        this.publishPresence();
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => this.publishPresence(), 3000);

        clearInterval(this.pruneTimer);
        this.pruneTimer = setInterval(() => this._pruneOpponent(), 3000);
      });

      client.on("message", (topic, payloadBuf) => {
        if (this.client !== client || this.closing) return;
        const text = payloadBuf ? payloadBuf.toString("utf8") : "";
        const prefix = TOPIC_PREFIX + "/" + this.roomCode + "/";
        if (!topic.startsWith(prefix)) return;
        const sub = topic.slice(prefix.length);

        if (sub.startsWith("presence/")) {
          const peerId = sub.slice("presence/".length);
          if (peerId === this.clientId) return;
          if (!text) {
            if (this.opponent && this.opponent.id === peerId) {
              this.opponent = null;
              this.cb.onOpponentChange?.(null);
            }
            return;
          }
          try {
            const data = JSON.parse(text);
            if (!data || !data.id) return;
            if (Date.now() - (data.ts || 0) > 14000) return;
            const isNew = !this.opponent || this.opponent.id !== peerId;
            this.opponent = { ...data, id: peerId, lastSeen: Date.now() };
            if (this.isHost && data.isHost && peerId < this.clientId) {
              this.isHost = false;
              this.myPresence.isHost = false;
              this.publishPresence();
            }
            this.cb.onOpponentChange?.(this.opponent, isNew);
          } catch {}
        } else if (sub === "events") {
          if (!text) return;
          try {
            const ev = JSON.parse(text);
            if (!ev || ev.from === this.clientId) return;
            this.cb.onEvent?.(ev);
          } catch {}
        } else if (sub.startsWith("state/")) {
          const peerId = sub.slice("state/".length);
          if (peerId === this.clientId || !text) return;
          try {
            const st = JSON.parse(text);
            if (this.opponent && this.opponent.id === peerId) {
              this.opponent.lastSeen = Date.now();
            }
            this.cb.onState?.(st, peerId);
          } catch {}
        }
      });

      client.on("reconnect", () => {
        if (this.client !== client || this.closing) return;
        this.cb.onStatus?.("connecting", "Yeniden bağlanıyor...");
      });

      client.on("error", () => {
        if (this.client !== client || this.closing) return;
        if (!this.connected) {
          clearTimeout(this.connectTimeout);
          try { client.end(true); } catch {}
          this.brokerIdx = (this.brokerIdx + 1) % BROKERS.length;
          setTimeout(() => this._connectCurrentBroker(), 500);
        }
      });
    } catch {
      this.cb.onStatus?.("error", "Bağlantı hatası");
    }
  }

  _pruneOpponent() {
    if (this.opponent && Date.now() - (this.opponent.lastSeen || 0) > 13000) {
      this.opponent = null;
      this.cb.onOpponentChange?.(null);
    }
  }

  updatePresence(patch) {
    if (!this.myPresence) return;
    this.myPresence = { ...this.myPresence, ...patch, ts: Date.now() };
    this.publishPresence();
  }

  publishPresence() {
    if (!this.client || !this.connected || !this.roomCode || !this.myPresence) return;
    this.myPresence.ts = Date.now();
    this.client.publish(
      this._topic("presence/" + this.clientId),
      JSON.stringify(this.myPresence),
      { qos: 0, retain: true }
    );
  }

  sendEvent(type, payload = {}) {
    if (!this.client || !this.connected || !this.roomCode) return;
    this.client.publish(
      this._topic("events"),
      JSON.stringify({ type, from: this.clientId, ts: Date.now(), ...payload }),
      { qos: 0, retain: false }
    );
  }

  sendState(state) {
    if (!this.client || !this.connected || !this.roomCode) return;
    this.client.publish(
      this._topic("state/" + this.clientId),
      JSON.stringify(state),
      { qos: 0, retain: false }
    );
  }

  leave() {
    this.closing = true;
    clearTimeout(this.connectTimeout);
    clearInterval(this.heartbeatTimer);
    clearInterval(this.pruneTimer);
    if (this.client && this.connected && this.roomCode) {
      try {
        this.client.publish(this._topic("presence/" + this.clientId), "", { qos: 0, retain: true });
      } catch {}
    }
    if (this.client) {
      try { this.client.end(true); } catch {}
    }
    this.client = null;
    this.connected = false;
    this.roomCode = null;
    this.opponent = null;
  }
}
