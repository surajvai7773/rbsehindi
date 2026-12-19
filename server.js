const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const STORE = path.join(ROOT, "storage");
const NOTES = path.join(STORE, "notes");
const PAYMENTS = path.join(STORE, "payments");
const DB = path.join(STORE, "db.json");
for (const d of [STORE, NOTES, PAYMENTS]) fs.mkdirSync(d, {recursive:true});

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-me-now";
const SECRET = process.env.SESSION_SECRET || "local-development-secret-change-this";
const UPI_ID = process.env.UPI_ID || "";
const UPI_NAME = process.env.UPI_NAME || "RBSE Hindi Notes";

function readDB() {
  try { return JSON.parse(fs.readFileSync(DB, "utf8")); }
  catch { return {notes:[], payments:[], sessions:{}}; }
}
function writeDB(db) { fs.writeFileSync(DB, JSON.stringify(db, null, 2)); }
let db = readDB();

app.use(express.json({limit:"1mb"}));
app.use(express.urlencoded({extended:true}));
app.use(express.static(path.join(ROOT, "public")));

function sign(value) {
  return crypto.createHmac("sha256", SECRET).update(value).digest("hex");
}
function setSession(res, role) {
  const token = crypto.randomBytes(24).toString("hex");
  db.sessions[token] = {role, expires: Date.now()+7*24*60*60*1000};
  writeDB(db);
  res.setHeader("Set-Cookie", `rbse_session=${token}.${sign(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${process.env.NODE_ENV==="production"?"; Secure":""}`);
}
function session(req) {
  const raw = (req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("rbse_session="));
  if (!raw) return null;
  const val = raw.slice("rbse_session=".length);
  const dot = val.indexOf(".");
  if (dot < 1) return null;
  const token = val.slice(0,dot), sig=val.slice(dot+1);
  if (sign(token)!==sig) return null;
  const s=db.sessions[token];
  if (!s || s.expires<Date.now()) return null;
  return s;
}
function requireAdmin(req,res,next) {
  if (session(req)?.role !== "admin") return res.status(401).json({error:"Admin login required"});
  next();
}
function safeNote(n) {
  return {id:n.id,title:n.title,className:n.className,subject:n.subject,description:n.description,price:n.price,packagePrice:n.packagePrice,createdAt:n.createdAt};
}
function hasAccess(req, noteId) {
  if (session(req)?.role==="admin") return true;
  const cookie=(req.headers.cookie||"");
  const paid = db.payments.some(p=>p.status==="approved" && p.noteIds.includes(noteId) && p.accessToken && cookie.includes(`rbse_paid_${p.id}=${p.accessToken}`));
  return paid;
}
const noteStorage = multer.diskStorage({
  destination: (req,file,cb)=>cb(null,NOTES),
  filename: (req,file,cb)=>cb(null,crypto.randomUUID()+".pdf")
});
const uploadNote = multer({storage:noteStorage,limits:{fileSize:25*1024*1024},fileFilter:(req,file,cb)=>{
  if (file.mimetype!=="application/pdf" && !file.originalname.toLowerCase().endsWith(".pdf")) return cb(new Error("Only PDF files are allowed"));
  cb(null,true);
}});
const proofStorage = multer.diskStorage({
  destination:(req,file,cb)=>cb(null,PAYMENTS),
  filename:(req,file,cb)=>cb(null,crypto.randomUUID()+".jpg")
});
const uploadProof = multer({storage:proofStorage,limits:{fileSize:5*1024*1024},fileFilter:(req,file,cb)=>{
   if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) return cb(new Error("Upload JPG, PNG or WEBP screenshot"));
  cb(null,true);
}});

app.get("/api/config",(req,res)=>res.json({upiConfigured:!!UPI_ID,upiId:UPI_ID,upiName:UPI_NAME}));
app.get("/api/notes",(req,res)=>{
  const cls=req.query.className, subject=req.query.subject;
  res.json(db.notes.filter(n=>(!cls||n.className===cls)&&(!subject||n.subject===subject)).map(safeNote));
});
app.post("/api/admin/login",(req,res)=>{
  const password=String(req.body.password||"");
  if (password!==ADMIN_PASSWORD) return res.status(401).json({error:"Password incorrect"});
  setSession(res,"admin"); res.json({ok:true});
});
app.post("/api/admin/logout",requireAdmin,(req,res)=>{
  const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("rbse_session="));
  if(raw){const val=raw.slice(13); const token=val.split(".")[0]; delete db.sessions[token]; writeDB(db);}
  res.setHeader("Set-Cookie","rbse_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"); res.json({ok:true});
});
app.get("/api/admin/me",(req,res)=>res.json({admin:session(req)?.role==="admin"}));
app.post("/api/admin/notes",requireAdmin,uploadNote.single("pdf"),(req,res)=>{
  if(!req.file) return res.status(400).json({error:"PDF file is required"});
  const {title,className,subject,description=""}=req.body;
  const price=Math.max(0,Math.round(Number(req.body.price||0)*100)/100);
  const packagePrice=Math.max(0,Math.round(Number(req.body.packagePrice||0)*100)/100);
  if(!title||!["9","10","11","12"].includes(className)||!subject||!Number.isFinite(price)||!Number.isFinite(packagePrice)){
    fs.unlinkSync(req.file.path); return res.status(400).json({error:"Fill all required fields correctly"});
  }
  const note={id:crypto.randomUUID(),title:String(title).slice(0,100),className,subject:String(subject).slice(0,60),description:String(description).slice(0,300),price,packagePrice,file:req.file.filename,createdAt:new Date().toISOString()};
  db.notes.push(note); writeDB(db); res.json({ok:true,note:safeNote(note)});
});
app.delete("/api/admin/notes/:id",requireAdmin,(req,res)=>{
  const n=db.notes.find(x=>x.id===req.params.id); if(!n)return res.status(404).json({error:"Not found"});
  try{fs.unlinkSync(path.join(NOTES,n.file));}catch{}
  db.notes=db.notes.filter(x=>x.id!==n.id); writeDB(db); res.json({ok:true});
});
app.get("/api/admin/payments",requireAdmin,(req,res)=>res.json(db.payments.map(p=>({...p,proofUrl:p.proof?`/api/admin/proof/${p.id}`:null}))));
app.get("/api/admin/proof/:id",requireAdmin,(req,res)=>{
  const p=db.payments.find(x=>x.id===req.params.id); if(!p||!p.proof)return res.sendStatus(404);
  res.sendFile(path.join(PAYMENTS,p.proof));
});
app.post("/api/admin/payments/:id/approve",requireAdmin,(req,res)=>{
  const p=db.payments.find(x=>x.id===req.params.id); if(!p)return res.sendStatus(404);
  p.status="approved"; p.accessToken=crypto.randomBytes(24).toString("hex"); p.reviewedAt=new Date().toISOString(); writeDB(db);
  res.json({ok:true,accessToken:p.accessToken,noteIds:p.noteIds});
});
app.post("/api/admin/payments/:id/reject",requireAdmin,(req,res)=>{
  const p=db.payments.find(x=>x.id===req.params.id); if(!p)return res.sendStatus(404);
  p.status="rejected"; writeDB(db); res.json({ok:true});
});
app.post("/api/purchase",uploadProof.single("proof"),(req,res)=>{
  const ids=String(req.body.noteIds||"").split(",").filter(Boolean);
  const utr=String(req.body.utr||"").trim().slice(0,40);
  const buyer=String(req.body.buyer||"").trim().slice(0,80);
  if(!ids.length||!utr||!buyer||!req.file){if(req.file)fs.unlinkSync(req.file.path);return res.status(400).json({error:"Name, UTR and payment screenshot are required"});}
  const notes=db.notes.filter(n=>ids.includes(n.id));
  if(notes.length!==ids.length){fs.unlinkSync(req.file.path);return res.status(400).json({error:"Invalid notes"});}
  const amount=notes.reduce((s,n)=>s+n.price,0);
  const p={id:crypto.randomUUID(),buyer,utr,noteIds:ids,amount,proof:req.file.filename,status:"pending",createdAt:new Date().toISOString()};
  db.payments.push(p); writeDB(db); res.json({ok:true,message:"Payment proof submitted. Admin approval is pending."});
});
app.get("/api/access/:id",(req,res)=>{
  const p=db.payments.find(x=>x.status==="approved"&&x.noteIds.includes(req.params.id)&&x.accessToken);
  if(!p)return res.json({allowed:false});
  const token=req.query.token;
  if(token!==p.accessToken)return res.json({allowed:false});
  res.setHeader("Set-Cookie",`rbse_paid_${p.id}=${p.accessToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${process.env.NODE_ENV==="production"?"; Secure":""}`);
  res.json({allowed:true});
});
app.get("/api/notes/:id/pdf",(req,res)=>{
  if(!hasAccess(req,req.params.id))return res.status(403).send("Payment not approved or access not granted.");
  const n=db.notes.find(x=>x.id===req.params.id); if(!n)return res.sendStatus(404);
  res.type("application/pdf").sendFile(path.join(NOTES,n.file));
});
app.get("*",(req,res)=>res.sendFile(path.join(ROOT,"public","index.html")));
app.use((err,req,res,next)=>{console.error(err.message);res.status(400).json({error:err.message||"Request failed"});});
app.listen(PORT,()=>console.log(`RBSE Hindi running on port ${PORT}`));
