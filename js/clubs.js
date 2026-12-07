import { esc, toast } from "./util.js";

export const HOME = "taodan";
export const defaultClub = { id: HOME, name: "Sân 8 Tao Đàn", place: "" };
export function rolesOf(p) {
  if (!p || p.status !== "approved") return {};
  return p.clubs ? Object.fromEntries(Object.entries(p.clubs).map(([id,role])=>[id,role === "manager" ? "mod" : role])) : { [HOME]: p.role === "mod" ? "mod" : "user" };
}
export function sportsBackend(base, id) {
  const scoped = Object.create(base);
  const path = col => id === HOME || col === "users" ? col : "clubs/" + id + "/" + col;
  for (const name of ["watchDoc","watchCol","newId","add","set","update","remove","transact"]) {
    scoped[name] = (col, ...args) => base[name](path(col), ...args);
  }
  scoped.batch = ops => base.batch(ops.map(op => ({ ...op, col: path(op.col) })));
  return scoped;
}
export function switchClub(id) {
  const url = new URL(location.href);
  url.searchParams.set("server", id);
  url.hash = "/rank";
  location.assign(url);
}

export function directory(root, backend, profile, clubs, users, current) {
  const admin = profile.role === "admin";
  const panel = (title, body) => '<section class="card stack-s"><h2 class="h3">'+title+'</h2>'+body+'</section>';
  const row = (name, detail, action) => '<div class="urow"><div class="grow"><b>'+esc(name)+'</b><div class="small muted">'+esc(detail)+'</div></div>'+action+'</div>';
  const button = (attr,id,label) => '<button class="btn sm" '+attr+'="'+esc(id)+'">'+label+'</button>';
  const regular = users.filter(u => u.role !== "admin" && ["approved","pending","rejected"].includes(u.status));
  const check = (name,id,label,on) => '<label><input type="checkbox" name="'+name+'" value="'+esc(id)+'" '+(on?'checked':'')+'> '+esc(label)+'</label>';
  let body = "";
  if (!current) {
    body += panel(admin ? "Tất cả server" : "Server của bạn", clubs.map(g => row(g.name,g.place || (rolesOf(profile)[g.id]==="mod"?"Quản trị viên":""),button("data-open",g.id,"Vào server"))).join("") || "Chưa có server được duyệt.");
    if (admin) {
      body += panel("Tạo server thi đấu", '<form id="newClub" class="stack-s"><label class="field">Tên server<input name="name" maxlength="64" required></label><label class="field">Địa điểm (tùy chọn)<input name="place" maxlength="120"></label><fieldset><legend>Quản trị viên phụ trách</legend>'+regular.filter(u=>u.status==="approved").map(u=>check("manager",u.id,u.displayName,false)).join(" ")+'</fieldset><button class="btn primary">Tạo server</button></form>');
      body += panel("Duyệt đăng ký và gán server",regular.map(u=>'<form class="stack-s" data-assign="'+esc(u.id)+'"><strong>'+esc(u.displayName)+' · @'+esc(u.username)+'</strong>'+clubs.map(g=>check("club",g.id,g.name,!!rolesOf(u)[g.id])).join("")+'<button class="btn sm">Lưu server</button></form>').join(""));
    }
  } else {
    body += panel("Thành viên server",regular.filter(u=>rolesOf(u)[current.id]).map(u=>row(u.displayName,rolesOf(u)[current.id]==="mod"?"Quản trị viên":"Thành viên",admin?button("data-role",u.id,rolesOf(u)[current.id]==="mod"?"Thu quyền quản trị":"Gán quản trị"):"")).join("")||"Chưa có thành viên.");
    body += panel("Duyệt thành viên vào server",regular.filter(u=>!rolesOf(u)[current.id]).map(u=>row(u.displayName,"@"+u.username,button("data-approve",u.id,"Duyệt vào server")+(admin && u.status==="approved"?button("data-role",u.id,"Gán quản trị"):""))).join("")||"Đã duyệt tất cả tài khoản.");
  }
  root.innerHTML = '<main class="view stack-s"><h1 class="h">'+esc(current?.name || (admin?"Quản trị toàn hệ thống":"Vui lòng chọn server thi đấu"))+'</h1>'+body+
    (current?button("data-open",current.id,"Về sân thi đấu"):"")+'<button class="btn" id="clubLogout">Đăng xuất</button></main>';
  root.querySelector("#clubLogout").onclick=()=>backend.logout();
  root.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>switchClub(b.dataset.open));
  const run = async (b, fn) => { b.disabled=true; try { await fn(); toast("Đã lưu"); } catch(e){toast(backend.errorText(e),"err");} finally {b.disabled=false;} };
  root.querySelectorAll("form").forEach(form=>form.onsubmit=e=>{
    e.preventDefault(); const fields=new FormData(form);
    run(form.querySelector("button"),async()=>{
      if(form.id==="newClub"){
        const name=fields.get("name").trim();
        if(!name || clubs.some(c=>c.name.toLocaleLowerCase("vi")===name.toLocaleLowerCase("vi")))throw Error("Hãy chọn tên server khác.");
        const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(name.normalize("NFC").toLocaleLowerCase("vi")));
        const id="g"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
        const changes=fields.getAll("manager").map(uid=>({uid,patch:user=>clubPatch(user,id,"manager")}));
        await backend.saveClubRoles(changes,{id,name,place:fields.get("place").trim()}); switchClub(id);
      } else {
        const u=regular.find(v=>v.id===form.dataset.assign);
        const ids=fields.getAll("club");
        if(!ids.length)throw Error("Chọn ít nhất một server.");
        await backend.saveClubRoles([{uid:u.id,patch:latest=>({status:"approved",clubs:Object.fromEntries(ids.map(id=>[id,rolesOf(latest)[id]||"user"]))})}]);
      }
    });
  });
  root.querySelectorAll("[data-role],[data-approve]").forEach(b=>b.onclick=()=>run(b,async()=>{
    const u=regular.find(v=>v.id===(b.dataset.role||b.dataset.approve));
    const role=b.dataset.role && rolesOf(u)[current.id]!=="mod"?"mod":"user";
    await backend.saveClubRoles([{uid:u.id,patch:latest=>{
      if(b.dataset.role && latest.clubs?.[current.id]==="manager"){
        const clubs={...latest.clubs}; delete clubs[current.id]; return {clubs};
      }
      const next=role==="mod" && !rolesOf(latest)[current.id] ? "manager" : role;
      return {...clubPatch(latest,current.id,next),status:"approved",grantClub:current.id};
    }}]);
  }));
}
function clubPatch(user,id,role) {
  return user.clubs ? { ["clubs."+id]:role } : { clubs:{...rolesOf(user),[id]:role} };
}
