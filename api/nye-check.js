// Single-event Fire TV health receipts. No URLs, client IPs, device IDs or
// remote commands in the payload. Each receiver can report for itself only.
import { createHash, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { get, put } from "@vercel/blob";

const verifiers = {
  "4": "67203316f6f30b43a7cc65d1e999890c463b621832f5bb453e9634cd779ff7b3",
  "5": "440245fa242f83138d012cb34532a29c7ddd445780936b1ae5f3e3dd4633910f",
  "6": "250a6f281e99223ff6c3fd5f3a2b99f522c7e376c59db7e6fc3b88238a8dce79",
  "7": "4c19c136f69a58802b8ab0a7547c17123106f8b5c9dbf95e7f8e819e95e64cf2",
  "9": "7c5997bbb699f5f390435113a06617e478ff5f7f55db5b8650c3362455c2edfc",
  "12": "80f91fa5e752f608eed1dabfd576302c514e0e9524c1541bbe85b7042dee1834",
  "13": "598921b9911b49327cffbe5cf84f50066d1c2f04b52b738df7462341b2244ce3",
  "15": "9385dfce54b5388028697e483fc14ca73399bd95c7d16c57622ae8409c049442",
  "16": "eccde932799f9a94d32cf69ec99c949913ef16c0d56ac0123aa3c6e3cfb9213b",
  "18": "ad9f0218c196d85ef6ddb4d74f980e89a0981221dc743756eca20526c0fa640c"
};
const opens = Date.parse("2026-12-30T00:00:00-05:00");
const due = Date.parse("2026-12-31T23:45:00-05:00");
const close = Date.parse("2026-12-31T23:50:00-05:00");
const expires = Date.parse("2027-01-01T00:05:00-05:00");

const reply = (text, status = 200, type = "text/plain") =>
  new Response(text, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag":"noindex, noarchive", "Content-Type": type } });
const denied = () => reply("unavailable", 403);
function open(mode, now, write) {
  if (mode === "test") return now >= opens && now < due - 60000;
  return mode === "event" && now >= due - (write ? 2500 : 0) && now < (write ? close : expires);
}
function keyFor(req, tv) {
  if (!Number.isInteger(tv) || !Object.hasOwn(verifiers, tv)) return;
  const token = req.headers.get("authorization")?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!token) return;
  const digest = createHash("sha256").update(token).digest();
  if (!timingSafeEqual(digest, Buffer.from(verifiers[tv],"hex"))) return;
  return Buffer.from(token, "hex");
}
function valid({ armed, restored, silk, mode }) {
  return typeof armed === "string" && /^[01]{3}$/.test(armed)
    && typeof restored === "string" && /^[01]{3}$/.test(restored)
    && (mode !== "test" || restored === "000")
    && [...restored].every((v, i) => v === "0" || armed[i] === "1")
    && typeof silk === "boolean";
}
// Use a separate opaque object per TV and mode. Store only authenticated
// ciphertext, even in the signage project's existing public media store.
function pathFor(key, mode) {
  return "nye-receipts/" + createHash("sha256").update("onpar/2027/" + mode + "/").update(key).digest("hex") + ".bin";
}
function pack(key, path, value) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm",key,nonce);
  cipher.setAAD(Buffer.from(path));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]);
}
function unpack(key, path, data) {
  const decipher = createDecipheriv("aes-256-gcm",key,data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  decipher.setAAD(Buffer.from(path));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
}

export async function POST(req) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      Number(req.headers.get("content-length")) > 256) return denied();
  let input;
  try {
    const body = await req.text();
    if (body.length > 256) return denied();
    input = JSON.parse(body);
  } catch { return denied(); }
  const { tv, mode, armed, restored, silk } = input || {};
  const permission = keyFor(req,tv), reportedAt = Date.now();
  if (!permission || !open(mode,reportedAt,true) || Object.keys(input).length !== 5 || !valid(input)) return denied();
  try {
    const key = recordKey(tv);
    const path = pathFor(key,mode);
    const data = pack(key,path,{tv,mode,reportedAt,armed,restored,silk});
    await put(path,data,{access:"public",addRandomSuffix:false,allowOverwrite:true,
      contentType:"application/octet-stream",cacheControlMaxAge:60});
    return reply("ok");
  } catch { return reply("retry",503); }
}

function storage() {
  const base = process.env.NYE_STATUS_KEY?.trim();
  if (!/^[0-9a-f]{64}$/.test(base || "")) throw Error("Missing storage configuration");
  return Buffer.from(base,"hex");
}
function recordKey(tv) {
  return createHash("sha256").update("onpar/2027/receiver/" + tv).update(storage()).digest();
}
async function load(tv,mode) {
  const key = recordKey(tv);
  const path = pathFor(key,mode);
  const result = await get(path,{access:"public",useCache:false});
  if (result === null) return {tv,mode,reportedAt:null};
  if (!result?.stream || result.statusCode !== 200) throw Error("Incomplete");
  const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
  const report = unpack(key,path,bytes);
  if (report.tv !== tv || report.mode !== mode || !valid(report) ||
      !Number.isSafeInteger(report.reportedAt) || !open(mode,report.reportedAt,true))
    throw Error("Invalid");
  return report;
}

// A separate one-event, read-only summary for the cloud notification.
// No input here can change timers or write a receipt. No test result can
// satisfy the real event. Wait through retries before listing absentees.
async function summary(query) {
  const now = Date.now(), mode = query.get("mode");
  const report = query.get("report");
  if (!open(mode,now,false) || !/^[0-9a-f]{32}$/.test(report)) return denied();
  const code = createHash("sha256").update("onpar/2027/read/" + mode).update(storage()).digest().subarray(0,16);
  if (!timingSafeEqual(code,Buffer.from(report,"hex"))) return denied();
  if (mode === "event" && now < due + 65000)
    return reply(JSON.stringify({status:"waiting",retryAt:new Date(due+65000).toISOString()}),200,"application/json");
  const numbers = Object.keys(verifiers).map(Number);
  const rows = await Promise.all(numbers.map(tv=>load(tv,mode)));
  const missing=[], offPage=[], unconfirmed=[], restored=[];
  const times=["11:50:03 PM","12:00:00 AM","12:04:33 AM"];
  let confirmed=0;
  for (const row of rows) {
    if (row.reportedAt === null || (mode === "test" && now - row.reportedAt > 180000)){
      missing.push(row.tv);
      continue;
    }
    if (!row.silk) offPage.push(row.tv);
    for (let i=0;i<3;i++) {
      if (row.armed[i] === "1") confirmed++;
      else unconfirmed.push({tv:row.tv,time:times[i]});
      if(row.restored[i] === "1") restored.push({tv:row.tv,time:times[i]});
    }
  }
  return reply(JSON.stringify({status:"complete",mode,asOf:new Date(now).toISOString(),checked:numbers,
    missing,offPage,confirmed,expected:numbers.length*times.length,restored,unconfirmed}),200,"application/json");
}
export async function GET(req) {
  const query = new URL(req.url).searchParams;
  try {
    if (query.has("report")) return await summary(query);
    const tv = Number(query.get("tv")), mode = query.get("mode");
    if (!keyFor(req,tv) || !open(mode,Date.now(),false)) return denied();
    return reply(JSON.stringify(await load(tv,mode)),200,"application/json");
  } catch { return reply("retry",503); }
}
