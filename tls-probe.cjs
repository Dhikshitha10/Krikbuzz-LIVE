const tls = require("tls");

const hosts = [
 "ac-abbkdsd-shard-00-00.egqokaq.mongodb.net",
 "ac-abbkdsd-shard-00-01.egqokaq.mongodb.net",
 "ac-abbkdsd-shard-00-02.egqokaq.mongodb.net"
];

async function check(host, version) {
 return new Promise(resolve => {
  const s = tls.connect({
   host,
   port: 27017,
   servername: host,
   minVersion: version,
   maxVersion: version,
   rejectUnauthorized: true
  }, () => {
   console.log(host, version, "TLS_OK", s.getProtocol());
   s.end();
   resolve();
  });
  s.setTimeout(8000, () => {
   console.log(host, version, "TIMEOUT");
   s.destroy();
   resolve();
  });
  s.on("error", e => {
   console.log(host, version, "FAILED", e.code || e.message);
   resolve();
  });
 });
}

(async () => {
 for (const host of hosts) {
  await check(host, "TLSv1.2");
  await check(host, "TLSv1.3");
 }
})();
