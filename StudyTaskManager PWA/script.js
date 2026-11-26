"use strict";
const TASKS_KEY="stm_tasks_v1", SETTINGS_KEY="stm_settings_v1", PLANS_KEY="stm_plans_v1", DIARY_KEY="stm_diary_v1";
const $=id=>document.getElementById(id);
function readStorage(key,fallback){try{const value=localStorage.getItem(key);return value?JSON.parse(value):fallback}catch(e){console.error("読み込みエラー",key,e);return fallback}}
function writeStorage(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch(e){showToast("保存できませんでした。空き容量を確認してください。");return false}}

// 読み込み時にIDがない・重複している課題・予定にユニークなIDを確実に付与
let rawTasks=readStorage(TASKS_KEY,[]);
let tasks=Array.isArray(rawTasks)?rawTasks.map((t,idx)=>({...t, id:(t.id!==undefined&&t.id!==null&&t.id!=="")?t.id:(Date.now()+idx)})):[];

let rawPlans=readStorage(PLANS_KEY,[]);
let plans=Array.isArray(rawPlans)?rawPlans.map((p,idx)=>({...p, id:(p.id!==undefined&&p.id!==null&&p.id!=="")?p.id:(Date.now()+idx)})):[];

let diaries=readStorage(DIARY_KEY,[]),settings=readStorage(SETTINGS_KEY,{language:"ja",theme:"colorful"});
if(!Array.isArray(diaries))diaries=[];
let editingTaskId=null,editingPlanId=null,selectedDate=dateString(new Date()),calendarDate=new Date(),calendarMode="month",toastTimer;
function dateString(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function safeText(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function showToast(message){const t=$("toast");if(!t)return;t.textContent=message;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2300)}
function saveTasks(){return writeStorage(TASKS_KEY,tasks)}function savePlans(){return writeStorage(PLANS_KEY,plans)}function saveDiaries(){return writeStorage(DIARY_KEY,diaries)}function saveSettings(){return writeStorage(SETTINGS_KEY,settings)}
function taskTitle(t){return t.title??t.name??t.task??"名称未設定"}function taskDue(t){return t.dueDate??t.deadline??t.date??""}function taskDone(t){return Boolean(t.completed??t.done??t.isCompleted??false)}function taskSubject(t){return t.subject??t.category??""}function taskPriority(t){return t.priority??"普通"}function taskMemo(t){return t.memo??t.description??""}
function setPage(name){const target=$("page-"+name);if(!target)return;document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));target.classList.add("active");document.querySelectorAll(".nav-button").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("bottomNav").classList.remove("expanded");$("navToggle").textContent="⌄";$("navToggle").setAttribute("aria-expanded","false");if(name==="home")renderHome();if(name==="tasks")renderTasks();if(name==="plans")renderCalendar();if(name==="diary")renderDiaries();if(name==="data")renderData();window.scrollTo({top:0,behavior:"smooth"})}
function setupNavigation(){document.querySelectorAll(".nav-button").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.page)));document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.go)));$("navToggle").addEventListener("click",()=>{const nav=$("bottomNav"),open=nav.classList.toggle("expanded");$("navToggle").textContent=open?"⌃":"⌄";$("navToggle").setAttribute("aria-expanded",String(open))});$("quickAddBtn").addEventListener("click",()=>setPage("add"))}

function resetTaskForm(){$("taskForm").reset();editingTaskId=null;$("taskFormHeading").textContent="課題を追加";$("saveTaskButton").textContent="課題を保存"}
function editTask(id){const t=tasks.find(x=>String(x.id)===String(id));if(!t)return;editingTaskId=t.id;$("taskTitle").value=taskTitle(t);$("taskSubject").value=taskSubject(t);$("taskDueDate").value=taskDue(t);$("taskPriority").value=taskPriority(t);if($("taskRepeat"))$("taskRepeat").value="none";if($("taskRepeatDay"))$("taskRepeatDay").value="";if($("taskRepeatCount"))$("taskRepeatCount").value="5";$("taskMemo").value=taskMemo(t);$("taskFormHeading").textContent="課題を編集";$("saveTaskButton").textContent="変更を保存";setPage("add")}
function deleteTask(id){if(!confirm("この課題を削除しますか？"))return;tasks=tasks.filter(t=>String(t.id)!==String(id));saveTasks();renderAll();showToast("課題を削除しました。")}

// 個別の課題だけを正確に完了/未完了に切り替える処理
function toggleTask(id){
  const index=tasks.findIndex(x=>String(x.id)===String(id));
  if(index===-1)return;
  const currentDone=taskDone(tasks[index]);
  tasks[index].completed=!currentDone;
  tasks[index].done=!currentDone;
  saveTasks();
  renderAll();
  showToast(tasks[index].completed?"課題を完了にしました！":"未完了に戻しました。");
}

function taskCard(t){
  const done=taskDone(t);
  return `<article class="task-item ${done?"completed":""}">
    <input type="checkbox" class="task-select" data-id="${safeText(t.id)}" aria-label="選択" style="margin-right:4px; transform:scale(1.1); cursor:pointer;">
    <div class="item-main">
      <div class="item-title">${safeText(taskTitle(t))}</div>
      <div class="item-meta">${safeText(taskSubject(t)||"教科未設定")} ・ 期限：${safeText(taskDue(t)||"未設定")}</div>
      <span class="priority-tag">優先度：${safeText(taskPriority(t))}</span>
      ${taskMemo(t)?`<div class="item-meta">${safeText(taskMemo(t))}</div>`:""}
    </div>
    <div class="task-actions">
      <button class="done-button" data-action="toggle-task" data-id="${safeText(t.id)}">${done?"未完了":"完了"}</button>
      <button data-action="edit-task" data-id="${safeText(t.id)}">編集</button>
      <button data-action="delete-task" data-id="${safeText(t.id)}">削除</button>
    </div>
  </article>`;
}

function renderTasks(){
  if(!$("taskList"))return;
  const q=$("taskSearch").value.trim().toLowerCase(),filter=$("taskFilter").value,sort=$("taskSort").value;
  let list=tasks.filter(t=>{const done=taskDone(t);if(filter==="pending"&&done)return false;if(filter==="completed"&&!done)return false;return [taskTitle(t),taskSubject(t),taskMemo(t)].join(" ").toLowerCase().includes(q)});
  list.sort((a,b)=>sort==="new"?Number(b.id||0)-Number(a.id||0):sort==="priority"?(({高:0,普通:1,低:2}[taskPriority(a)]??1)-({高:0,普通:1,低:2}[taskPriority(b)]??1)):(taskDue(a)||"9999").localeCompare(taskDue(b)||"9999"));
  $("taskList").innerHTML=list.length?list.map(taskCard).join(""):'<div class="empty-state">該当する課題はありません。</div>';
  const selectAll=$("selectAllTasks");
  if(selectAll)selectAll.checked=false;
}

function renderHome(){const pending=tasks.filter(t=>!taskDone(t)),done=tasks.filter(taskDone),today=dateString(new Date());$("homePending").textContent=pending.length;$("homeCompleted").textContent=done.length;$("homePlans").textContent=plans.filter(p=>p.date===today).length+tasks.filter(t=>taskDue(t)===today).length;const todayTasks=pending.filter(t=>taskDue(t)===today);$("homeTaskList").innerHTML=todayTasks.length?todayTasks.map(t=>`<div class="list-item"><div class="item-main"><div class="item-title">${safeText(taskTitle(t))}</div><div class="item-meta">${safeText(taskSubject(t)||"教科未設定")}</div></div><button class="mini-action" data-action="toggle-task" data-id="${safeText(t.id)}">完了</button></div>`).join(""):'<div class="empty-state">今日が期限の未完了課題はありません。</div>';const allPending=[...pending].sort((a,b)=>{const da=taskDue(a)||"9999-99-99",db=taskDue(b)||"9999-99-99";return da.localeCompare(db)||String(taskTitle(a)).localeCompare(String(taskTitle(b)),"ja")});$("homeUnfinishedTaskList").innerHTML=allPending.length?allPending.map(t=>`<div class="list-item"><div class="item-main"><div class="item-title">${safeText(taskTitle(t))}</div><div class="item-meta">${safeText(taskSubject(t)||"教科未設定")} ・ ${taskDue(t)?"期限："+safeText(taskDue(t)):"期限未設定"}</div><span class="priority-tag">優先度：${safeText(taskPriority(t))}</span></div><div class="task-actions"><button class="done-button" data-action="toggle-task" data-id="${safeText(t.id)}">完了</button><button data-action="edit-task" data-id="${safeText(t.id)}">編集</button></div></div>`).join(""):'<div class="empty-state">未完了の課題はありません。すべて完了しています！</div>';const upcoming=pending.filter(t=>taskDue(t)>=today&&taskDue(t)).sort((a,b)=>taskDue(a).localeCompare(taskDue(b))).slice(0,5);$("upcomingTaskList").innerHTML=upcoming.length?upcoming.map(t=>`<div class="list-item"><div class="item-main"><div class="item-title">${safeText(taskTitle(t))}</div><div class="item-meta">${safeText(taskDue(t))} ・ ${safeText(taskSubject(t)||"教科未設定")}</div></div></div>`).join(""):'<div class="empty-state">期限が近い課題はありません。</div>'}

// 課題保存処理（毎日・毎週の一括生成対応）
$("taskForm").addEventListener("submit",e=>{
  e.preventDefault();
  const title=$("taskTitle").value.trim();
  if(!title){showToast("課題名を入力してください。");return}
  const subject=$("taskSubject").value,dueDate=$("taskDueDate").value,priority=$("taskPriority").value,memo=$("taskMemo").value.trim();
  const repeat=$("taskRepeat")?$("taskRepeat").value:"none";
  const repeatDay=$("taskRepeatDay")?$("taskRepeatDay").value:"";
  const repeatCount=$("taskRepeatCount")?parseInt($("taskRepeatCount").value,10)||1:1;

  if(editingTaskId!==null){
    const i=tasks.findIndex(t=>String(t.id)===String(editingTaskId));
    if(i>=0)tasks[i]={...tasks[i],title,subject,dueDate,priority,memo};
    showToast("課題を変更しました。");
  }else{
    if(repeat==="none"){
      tasks.push({id:Date.now()+Math.floor(Math.random()*10000),title,subject,dueDate,priority,memo,completed:false,createdAt:new Date().toISOString()});
      showToast("課題を追加しました！");
    }else{
      const baseDateStr=dueDate||dateString(new Date());
      const [y, m, d]=baseDateStr.split("-").map(Number);
      let startDate=new Date(y, m - 1, d);

      if(repeat==="weekly"&&repeatDay!==""){
        const targetDayNum=parseInt(repeatDay,10);
        const currentDayNum=startDate.getDay();
        let diff=targetDayNum-currentDayNum;
        if(diff<0) diff+=7;
        startDate.setDate(startDate.getDate()+diff);
      }

      let added=0;
      for(let i=0;i<repeatCount;i++){
        const targetDate=new Date(startDate);
        if(repeat==="daily"){
          targetDate.setDate(startDate.getDate()+i);
        }else if(repeat==="weekly"){
          targetDate.setDate(startDate.getDate()+(i*7));
        }
        const dateStr=`${targetDate.getFullYear()}-${String(targetDate.getMonth()+1).padStart(2,"0")}-${String(targetDate.getDate()).padStart(2,"0")}`;
        
        tasks.push({
          id: Date.now() + i + Math.floor(Math.random() * 100000),
          title: title,
          subject,
          dueDate: dateStr,
          priority,
          memo,
          completed: false,
          createdAt: new Date().toISOString()
        });
        added++;
      }
      showToast(`${added}件の課題を一括登録しました！`);
    }
  }
  saveTasks();
  resetTaskForm();
  renderAll();
  setPage("tasks");
});

document.addEventListener("change", e => {
  if (e.target && e.target.id === "selectAllTasks") {
    const checked = e.target.checked;
    document.querySelectorAll(".task-select").forEach(cb => cb.checked = checked);
  }
});

document.addEventListener("click", e => {
  if (e.target && e.target.id === "batchDeleteButton") {
    const selectedIds = [...document.querySelectorAll(".task-select:checked")].map(cb => cb.dataset.id);
    if (selectedIds.length === 0) {
      showToast("削除する課題が選択されていません。");
      return;
    }
    if (!confirm(`選択した ${selectedIds.length}件の課題を削除しますか？`)) return;
    tasks = tasks.filter(t => !selectedIds.includes(String(t.id)));
    saveTasks();
    renderAll();
    showToast(`${selectedIds.length}件の課題を削除しました。`);
  }
});

function plansOn(date){return plans.filter(p=>p.date===date)}
function tasksOn(date){return tasks.filter(t=>taskDue(t)===date)}

function renderCalendar(){
  const y=calendarDate.getFullYear(),m=calendarDate.getMonth();let start,count;
  if(calendarMode==="month"){
    start=new Date(y,m,1);
    start.setDate(start.getDate()-start.getDay());
    count=42;
    $("calendarTitle").textContent=`${y}年 ${m+1}月`;
  }else{
    start=new Date(calendarDate);
    start.setDate(start.getDate()-start.getDay());
    count=7;
    const end=new Date(start);
    end.setDate(end.getDate()+6);
    $("calendarTitle").textContent=`${start.getMonth()+1}/${start.getDate()} 〜 ${end.getMonth()+1}/${end.getDate()}`;
  }
  $("calendarGrid").innerHTML=Array.from({length:count},(_,i)=>{
    const d=new Date(start);
    d.setDate(start.getDate()+i);
    const key=dateString(d);
    const dayPlans=plansOn(key).map(p=>({label:p.name||"予定",kind:"plan"}));
    const dayTasks=tasksOn(key).map(t=>({label:taskTitle(t)+" (課題)",kind:"task",done:taskDone(t)}));
    const items=[...dayPlans,...dayTasks],visible=items.slice(0,calendarMode==="month"?2:5);
    return `<button class="calendar-day ${calendarMode==="month"&&d.getMonth()!==m?"muted":""} ${key===dateString(new Date())?"today":""} ${key===selectedDate?"selected":""}" data-calendar-date="${key}"><span class="calendar-date-number">${d.getDate()}</span>${items.length?`<span class="calendar-event-list">${visible.map(item=>`<span class="calendar-event ${item.kind} ${item.done?"is-done":""}">${safeText(item.label)}</span>`).join("")}${items.length>visible.length?`<span class="calendar-event-more">+${items.length-visible.length}件</span>`:""}</span>`:""}</button>`;
  }).join("");
  document.querySelectorAll("[data-calendar-mode]").forEach(b=>b.classList.toggle("active",b.dataset.calendarMode===calendarMode));
  renderSelectedPlans();
}

function renderSelectedPlans(){
  $("selectedDateHeading").textContent=`${selectedDate.replaceAll("-","/")} の予定`;
  $("planDate").value=selectedDate;
  const dayTasks=tasksOn(selectedDate).sort((a,b)=>taskTitle(a).localeCompare(taskTitle(b),"ja"));
  const dayPlans=plansOn(selectedDate).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
  const taskHtml=dayTasks.map(t=>`<div class="list-item task-calendar-item ${taskDone(t)?"completed":""}"><div class="item-main"><div class="item-title">${safeText(taskTitle(t))} <span class="priority-tag">課題</span></div><div class="item-meta">${safeText(taskSubject(t)||"教科未設定")} ・ 提出期限</div>${taskMemo(t)?`<div class="item-meta">${safeText(taskMemo(t))}</div>`:""}</div><div class="task-actions"><button class="done-button" data-action="toggle-task" data-id="${safeText(t.id)}">${taskDone(t)?"未完了":"完了"}</button><button data-action="edit-task" data-id="${safeText(t.id)}">編集</button></div></div>`).join("");
  const planHtml=dayPlans.map(p=>`<div class="list-item"><div class="item-main"><div class="item-title">${safeText(p.name)}</div><div class="item-meta">${safeText(p.time||"時刻未設定")}${p.subject?" ・ "+safeText(p.subject):""}</div>${p.memo?`<div class="item-meta">${safeText(p.memo)}</div>`:""}</div><div class="task-actions"><button data-action="edit-plan" data-id="${safeText(p.id)}">編集</button><button data-action="delete-plan" data-id="${safeText(p.id)}">削除</button></div></div>`).join("");
  const html=taskHtml+planHtml;
  $("selectedPlanList").innerHTML=html||'<div class="empty-state">この日の予定はありません。</div>';
}

function resetPlanForm(){
  $("planForm").reset();
  $("planDate").value=selectedDate;
  editingPlanId=null;
  $("planFormTitle").textContent="予定を登録";
  $("savePlanButton").textContent="予定を保存";
}

function editPlan(id){
  const p=plans.find(x=>String(x.id)===String(id));
  if(!p)return;
  editingPlanId=p.id;
  $("planName").value=p.name||"";
  $("planDate").value=p.date||selectedDate;
  $("planTime").value=p.time||"";
  if($("planRepeat"))$("planRepeat").value="none";
  if($("planRepeatDay"))$("planRepeatDay").value="";
  if($("planRepeatCount"))$("planRepeatCount").value="5";
  $("planSubject").value=p.subject||"";
  $("planMemo").value=p.memo||"";
  $("planFormTitle").textContent="予定を編集";
  $("savePlanButton").textContent="変更を保存";
  $("planFormPanel").scrollIntoView({behavior:"smooth"});
}

function deletePlan(id){
  if(!confirm("この予定を削除しますか？"))return;
  plans=plans.filter(p=>String(p.id)!==String(id));
  savePlans();
  renderCalendar();
  renderHome();
  showToast("予定を削除しました。");
}

// 予定保存処理（毎日・毎週の一括生成対応）
$("planForm").addEventListener("submit",e=>{
  e.preventDefault();
  const name=$("planName").value.trim(), date=$("planDate").value;
  if(!name||!date){showToast("予定名と日付を入力してください。");return}
  const time=$("planTime").value;
  const subject=$("planSubject").value.trim();
  const memo=$("planMemo").value.trim();
  const repeat=$("planRepeat")?$("planRepeat").value:"none";
  const repeatDay=$("planRepeatDay")?$("planRepeatDay").value:"";
  const repeatCount=$("planRepeatCount")?parseInt($("planRepeatCount").value,10)||1:1;

  if(editingPlanId!==null){
    const i=plans.findIndex(p=>String(p.id)===String(editingPlanId));
    if(i>=0)plans[i]={...plans[i],name,date,time,subject,memo};
    showToast("予定を変更しました。");
  }else{
    if(repeat==="none"){
      plans.push({id:Date.now()+Math.floor(Math.random()*10000),name,date,time,subject,memo});
      showToast("予定を保存しました！");
    }else{
      const [y, m, d]=date.split("-").map(Number);
      let startDate=new Date(y, m - 1, d);

      if(repeat==="weekly"&&repeatDay!==""){
        const targetDayNum=parseInt(repeatDay,10);
        const currentDayNum=startDate.getDay();
        let diff=targetDayNum-currentDayNum;
        if(diff<0) diff+=7;
        startDate.setDate(startDate.getDate()+diff);
      }

      let added=0;
      for(let i=0;i<repeatCount;i++){
        const targetDate=new Date(startDate);
        if(repeat==="daily"){
          targetDate.setDate(startDate.getDate()+i);
        }else if(repeat==="weekly"){
          targetDate.setDate(startDate.getDate()+(i*7));
        }
        const dateStr=`${targetDate.getFullYear()}-${String(targetDate.getMonth()+1).padStart(2,"0")}-${String(targetDate.getDate()).padStart(2,"0")}`;
        
        plans.push({
          id: Date.now() + i + Math.floor(Math.random() * 100000),
          name,
          date: dateStr,
          time,
          subject,
          memo
        });
        added++;
      }
      showToast(`${added}件の予定を一括登録しました！`);
    }
  }

  selectedDate=date;
  calendarDate=new Date(date+"T12:00:00");
  savePlans();
  resetPlanForm();
  renderCalendar();
  renderHome();
});

$("calendarPrev").addEventListener("click",()=>{calendarMode==="month"?calendarDate.setMonth(calendarDate.getMonth()-1):calendarDate.setDate(calendarDate.getDate()-7);renderCalendar()});
$("calendarNext").addEventListener("click",()=>{calendarMode==="month"?calendarDate.setMonth(calendarDate.getMonth()+1):calendarDate.setDate(calendarDate.getDate()+7);renderCalendar()});
document.querySelectorAll("[data-calendar-mode]").forEach(b=>b.addEventListener("click",()=>{calendarMode=b.dataset.calendarMode;renderCalendar()}));
$("calendarGrid").addEventListener("click",e=>{const b=e.target.closest("[data-calendar-date]");if(!b)return;selectedDate=b.dataset.calendarDate;calendarDate=new Date(selectedDate+"T12:00:00");renderCalendar()});
$("addPlanButton").addEventListener("click",()=>{resetPlanForm();$("planFormPanel").scrollIntoView({behavior:"smooth"});$("planName").focus()});
$("cancelPlanEdit").addEventListener("click",resetPlanForm);

function resetDiaryForm(){$("diaryForm").reset();$("diaryDate").value=dateString(new Date())}
function renderDiaries(){const list=[...diaries].sort((a,b)=>(b.date||"").localeCompare(a.date||""));$("diaryList").innerHTML=list.length?list.map(d=>`<article class="diary-item"><div class="item-main"><div class="item-title">${safeText(d.date||"日付未設定")}</div><div class="item-meta">${d.minutes!==""&&d.minutes!=null?safeText(d.minutes)+"分":"勉強時間未入力"}${d.subjects?.length?" ・ "+safeText(d.subjects.join("、")):""}</div>${d.content?`<div class="item-meta">${safeText(d.content)}</div>`:""}${d.memo?`<div class="item-meta">${safeText(d.memo)}</div>`:""}</div><button class="mini-action" data-action="delete-diary" data-id="${safeText(d.id)}">削除</button></article>`).join(""):'<div class="empty-state">日誌の記録はまだありません。</div>'}
$("diaryForm").addEventListener("submit",e=>{e.preventDefault();const subjects=[...document.querySelectorAll('input[name="diarySubject"]:checked')].map(x=>x.value);diaries.push({id:Date.now(),date:$("diaryDate").value||dateString(new Date()),minutes:$("diaryMinutes").value===""?"":Number($("diaryMinutes").value),subjects,start:$("diaryStart").value,end:$("diaryEnd").value,content:$("diaryContent").value.trim(),memo:$("diaryMemo").value.trim()});if(saveDiaries()){resetDiaryForm();renderDiaries();renderData();showToast("日誌を保存しました！")}});
$("clearDiaryForm").addEventListener("click",resetDiaryForm);
function deleteDiary(id){if(!confirm("この日誌を削除しますか？"))return;diaries=diaries.filter(d=>String(d.id)!==String(id));saveDiaries();renderDiaries();renderData();showToast("日誌を削除しました。")}

function renderData(){const minutes=diaries.reduce((s,d)=>s+(Number(d.minutes)||0),0);$("totalStudyHours").textContent=Math.round(minutes/60*10)/10;$("diaryCount").textContent=diaries.length;$("completionRate").textContent=tasks.length?Math.round(tasks.filter(taskDone).length/tasks.length*100):0;const by={};diaries.forEach(d=>{const subs=d.subjects?.length?d.subjects:["教科未設定"];subs.forEach(s=>by[s]=(by[s]||0)+(Number(d.minutes)||0))});const entries=Object.entries(by).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...entries.map(x=>x[1]));$("subjectStats").innerHTML=entries.length?entries.map(([s,n])=>`<div class="subject-stat-row"><span class="subject-stat-name">${safeText(s)}</span><div class="progress-track"><div class="progress-fill" style="width:${Math.max(2,n/max*100)}%"></div></div><span class="subject-stat-time">${n}分</span></div>`).join(""):'<div class="empty-state">日誌に教科や勉強時間を記録すると集計されます。</div>';const recent=[...diaries].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,5);$("recentStudyRecords").innerHTML=recent.length?recent.map(d=>`<div class="list-item"><div class="item-main"><div class="item-title">${safeText(d.date)}</div><div class="item-meta">${Number(d.minutes)||0}分${d.subjects?.length?" ・ "+safeText(d.subjects.join("、")):""}</div></div></div>`).join(""):'<div class="empty-state">最近の記録はありません。</div>'}

function applySettings(){document.documentElement.dataset.theme=settings.theme||"colorful";$("themeSelect").value=settings.theme||"colorful";$("languageSelect").value=settings.language||"ja";document.documentElement.lang=settings.language||"ja"}
$("themeSelect").addEventListener("change",()=>{settings.theme=$("themeSelect").value;applySettings();saveSettings();showToast("テーマを変更しました。")});
function updateNotificationStatus(){if(!("Notification"in window)){$("notificationStatus").textContent="このブラウザーは通知に対応していません。";return}const p=Notification.permission;$("notificationStatus").textContent=p==="granted"?"通知は許可されています。":p==="denied"?"通知はブロックされています。":"通知はまだ設定されていません。"}
$("notificationButton").addEventListener("click",async()=>{if(!("Notification"in window)){showToast("このブラウザーは通知に対応していません。");return}if(!window.isSecureContext){showToast("通知設定にはHTTPSで開く必要があります。");return}try{await Notification.requestPermission();updateNotificationStatus();showToast("通知の設定を確認しました。")}catch(e){showToast("通知設定を変更できませんでした。")}});
$("exportButton").addEventListener("click",()=>{const backup={app:"Study Task Manager",exportedAt:new Date().toISOString(),tasks,plans,diaries,settings};const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`study-task-manager-backup-${dateString(new Date())}.json`;a.click();URL.revokeObjectURL(url);showToast("バックアップを書き出しました。")});

$("importFile").addEventListener("change",async e=>{
  const f=e.target.files[0];
  if(!f)return;
  try{
    const data=JSON.parse(await f.text());
    if(!data||!Array.isArray(data.tasks))throw Error("形式が違います");
    if(!confirm("現在のデータをバックアップ内のデータに置き換えます。よろしいですか？"))return;
    tasks=data.tasks;plans=Array.isArray(data.plans)?data.plans:[];diaries=Array.isArray(data.diaries)?data.diaries:[];settings=data.settings&&typeof data.settings==="object"?data.settings:{language:"ja",theme:"colorful"};
    saveTasks();savePlans();saveDiaries();saveSettings();applySettings();renderAll();showToast("バックアップを復元しました。");
  }catch(err){alert("バックアップを読み込めませんでした。正しいJSONファイルか確認してください。")}finally{e.target.value=""}
});

function renderAll(){renderHome();renderTasks();renderCalendar();renderDiaries();renderData()}

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-action]");
  if(!b)return;
  const id=b.dataset.id,a=b.dataset.action;
  if(a==="toggle-task")toggleTask(id);
  if(a==="edit-task")editTask(id);
  if(a==="delete-task")deleteTask(id);
  if(a==="edit-plan")editPlan(id);
  if(a==="delete-plan")deletePlan(id);
  if(a==="delete-diary")deleteDiary(id);
});

function init(){
  $("todayLabel").textContent=new Intl.DateTimeFormat("ja-JP",{year:"numeric",month:"long",day:"numeric",weekday:"short"}).format(new Date());
  $("diaryDate").value=dateString(new Date());
  $("planDate").value=selectedDate;
  setupNavigation();
  applySettings();
  updateNotificationStatus();
  renderAll();
  if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error))
}
init();


/* 多言語設定：検索可能な言語一覧。翻訳はアプリ内辞書で行うためオフラインでも動作します。 */
const STM_LANGUAGES = [
  {code:"ja",name:"日本語",search:"Japanese 日本語"},
  {code:"en",name:"English",search:"English 英語"},
  {code:"zh-CN",name:"简体中文",search:"Chinese Simplified 中国語 簡体字"},
  {code:"zh-TW",name:"繁體中文",search:"Chinese Traditional 中国語 繁体字"},
  {code:"ko",name:"한국어",search:"Korean 韓国語"},
  {code:"es",name:"Español",search:"Spanish スペイン語"},
  {code:"fr",name:"Français",search:"French フランス語"},
  {code:"de",name:"Deutsch",search:"German ドイツ語"},
  {code:"pt",name:"Português",search:"Portuguese ポルトガル語"},
  {code:"it",name:"Italiano",search:"Italian イタリア語"},
  {code:"ru",name:"Русский",search:"Russian ロシア語"},
  {code:"ar",name:"العربية",search:"Arabic アラビア語"},
  {code:"hi",name:"हिन्दी",search:"Hindi ヒンディー語"},
  {code:"id",name:"Bahasa Indonesia",search:"Indonesian インドネシア語"},
  {code:"th",name:"ไทย",search:"Thai タイ語"},
  {code:"vi",name:"Tiếng Việt",search:"Vietnamese ベトナム語"},
  {code:"tr",name:"Türkçe",search:"Turkish トルコ語"},
  {code:"nl",name:"Nederlands",search:"Dutch 오란다語"},
  {code:"pl",name:"Polski",search:"Polish ポーランド語"},
  {code:"sv",name:"Svenska",search:"Swedish スウェーデン語"}
];

const STM_TRANSLATIONS = {
  "ホーム":"Home","追加":"Add","課題一覧":"Tasks","設定":"Settings","予定":"Schedule","日誌":"Diary","データ":"Data",
  "今日も、自分のペースで。":"Study at your own pace today.","今日が期限の課題":"Tasks due today","一覧を見る":"View all","期限が近い課題":"Upcoming tasks",
  "課題を追加":"Add a task","やることを登録して、ひとつずつ進めよう。":"Add tasks and work through them one by one.",
  "課題名":"Task name","教科":"Subject","教科を選択":"Select a subject","提出期限":"Due date","優先度":"Priority","メモ":"Notes",
  "課題を保存":"Save task","入力をクリア":"Clear form","課題を編集":"Edit task","変更を保存":"Save changes",
  "課題の進み具合をまとめて確認。":"Keep track of your task progress.","すべて":"All","未完了":"Pending","完了":"Completed",
  "期限順":"Due date","新しい順":"Newest","優先度順":"Priority","課題・教科・メモを検索":"Search tasks, subjects, notes",
  "予定カレンダー":"Schedule calendar","日付を選んで勉強の予定を管理。":"Choose a date to manage your study plans.",
  "週表示":"Week","月表示":"Month","選択した日の予定":"Plans for selected day","予定を登録":"Add a plan","予定を編集":"Edit plan",
  "予定名":"Plan name","日付":"Date","時刻":"Time","予定を保存":"Save plan","＋ 予定":"＋ Plan",
  "学習日誌":"Study diary","書きたいことだけ、自由に記録しよう。":"Record only what you want.",
  "勉強時間（分）":"Study time (minutes)","教科（複数選択・任意）":"Subjects (select multiple, optional)",
  "開始時刻":"Start time","終了時刻":"End time","勉強したこと":"What you studied","感想・メモ":"Thoughts and notes",
  "日誌を保存":"Save diary","記録一覧":"Entries","学習データ":"Study data","日誌に記録した内容を集計。":"A summary of your diary entries.",
  "合計勉強時間":"Total study time","時間":"hours","日誌の記録":"Diary entries","課題完了率":"Task completion",
  "教科別の勉強時間":"Study time by subject","最近の記録":"Recent entries","使いやすい表示にカスタマイズ。":"Customize the app to your preference.",
  "テーマ":"Theme","アプリの配色を変更":"Change the app colors","カラフル":"Colorful","ライト":"Light","ダーク":"Dark",
  "言語":"Language","表示言語の設定":"Choose the display language","English（表示は一部対応）":"English",
  "通知":"Notifications","通知設定":"Notification settings","データのバックアップ":"Back up your data",
  "課題・予定・日誌・設定をJSONファイルに保存できます。":"Save tasks, plans, diary entries, and settings to a JSON file.",
  "バックアップを書き出す":"Export backup","バックアップを復元":"Restore backup","アプリについて":"About",
  "利用規約（概要）":"Terms of use (summary)","プライバシーについて":"Privacy",
  "登録課題":"Total tasks","完了課題":"Completed tasks","今日の予定":"Today's plans",
  "教科未設定":"No subject","期限未設定":"No due date","名称未設定":"Untitled",
  "この日の予定はありません。":"No plans for this day.","予定はまだありません。":"There are no plans yet.",
  "日誌の記録はまだありません。":"There are no diary entries yet.","最近の記録はありません。":"No recent entries.",
  "該当する課題はありません。":"No matching tasks.","今日が期限の未完了課題はありません。":"No pending tasks are due today.",
  "期限が近い課題はありません。":"No upcoming tasks.","日誌に教科や勉強時間を記録すると集計されます。":"Add subjects and study time to your diary to see statistics.",
  "時刻未設定":"No time set","優先度：":"Priority: ","期限：":"Due: ","高":"High","普通":"Normal","低":"Low",
  "国語":"Japanese","数学":"Math","英語":"English","理科":"Science","社会":"Social studies","その他":"Other",
  "編集":"Edit","削除":"Delete","未完了に戻す":"Mark pending",
  "通知は許可されています。":"Notifications are allowed.",
  "通知はブロックされています。ブラウザー設定を確認してください。":"Notifications are blocked. Check your browser settings.",
  "通知はまだ設定されていません。":"Notifications have not been set up yet.",
  "このブラウザーは通知に対応していません。":"This browser does not support notifications.",
  "通知の状態を確認中":"Checking notification status",
  "毎日の課題と学習記録を管理するためのアプリです。":"An app for managing daily tasks and study records.",
  "データはこの端末のブラウザー内に保存されます。":"Your data is stored in this browser on this device."
};
const STM_JA_TEXT = Object.fromEntries(Object.entries(STM_TRANSLATIONS).map(([ja,en]) => [en,ja]));

/* 各言語の主要メニュー・見出し。未収録の細かな文章は日本語のまま表示します。 */
const STM_CORE_TRANSLATIONS = {
  "zh-CN":{"ホーム":"首页","追加":"添加","課題一覧":"任务列表","設定":"设置","予定":"日程","日誌":"学习日志","データ":"数据","今日も、自分のペースで。":"今天也按照自己的节奏学习。","課題を追加":"添加任务","課題名":"任务名称","教科":"科目","提出期限":"截止日期","優先度":"优先级","メモ":"备注","課題を保存":"保存任务","課題一覧":"任务列表","予定カレンダー":"日程日历","週表示":"周视图","月表示":"月视图","学習日誌":"学习日志","学習データ":"学习数据","テーマ":"主题","言語":"语言","通知":"通知","日本語":"日语"},
  "zh-TW":{"ホーム":"首頁","追加":"新增","課題一覧":"任務清單","設定":"設定","予定":"行程","日誌":"學習日誌","データ":"資料","今日も、自分のペースで。":"今天也按照自己的步調學習。","課題を追加":"新增任務","課題名":"任務名稱","教科":"科目","提出期限":"截止日期","優先度":"優先順序","メモ":"備註","課題を保存":"儲存任務","予定カレンダー":"行事曆","週表示":"週檢視","月表示":"月檢視","学習日誌":"學習日誌","学習データ":"學習資料","テーマ":"主題","語言":"語言","通知":"通知","日本語":"日文"},
  "ko":{"ホーム":"홈","追加":"추가","課題一覧":"과제 목록","設定":"설정","予定":"일정","日誌":"학습 일지","データ":"데이터","今日も、自分のペースで。":"오늘도 나만의 속도로 공부해요.","課題を追加":"과제 추가","課題名":"과제명","教科":"과목","提出期限":"마감일","優先度":"우선순위","メモ":"메모","課題를保存":"과제 저장","予定カレンダー":"일정 달력","週表示":"주간 보기","月表示":"월간 보기","学習日誌":"학습 일지","学習データ":"학습 데이터","テーマ":"테마","言語":"언어","通知":"알림","日本語":"일본어"},
  "es":{"ホーム":"Inicio","追加":"Añadir","課題一覧":"Tareas","設定":"Configuración","予定":"Agenda","日誌":"Diario","データ":"Datos","今日も、自分のペースで。":"Estudia hoy a tu propio ritmo.","課題を追加":"Añadir tarea","課題名":"Nombre de la tarea","教科":"Asignatura","提出期限":"Fecha límite","優先度":"Prioridad","メモ":"Notas","課題を保存":"Guardar tarea","予定カレンダー":"Calendario","週表示":"Semana","月表示":"Mes","学習日誌":"Diario de estudio","学習データ":"Datos de estudio","テーマ":"Tema","言語":"Idioma","通知":"Notificaciones","日本語":"Japonés"},
  "fr":{"ホーム":"Accueil","追加":"Ajouter","課題一覧":"Tâches","設定":"Paramètres","予定":"Planning","日誌":"Journal","データ":"Données","今日も、自分のペースで。":"Étudiez à votre propre rythme.","課題を追加":"Ajouter une tâche","課題名":"Nom de la tâche","教科":"Matière","提出期限":"Date limite","優先度":"Priorité","メモ":"Notes","課題を保存":"Enregistrer la tâche","予定カレンダー":"Calendrier","週表示":"Semaine","月表示":"Mois","学習日誌":"Journal d’étude","学習データ":"Données d’étude","テーマ":"Thème","言語":"Langue","通知":"Notifications","日本語":"Japonais"},
  "de":{"ホーム":"Startseite","追加":"Hinzufügen","課題一覧":"Aufgaben","設定":"Einstellungen","予定":"Planung","日誌":"Lerntagebuch","データ":"Daten","今日も、自分のペースで。":"Lerne heute in deinem eigenen Tempo.","課題を追加":"Aufgabe hinzufügen","課題名":"Aufgabenname","教科":"Fach","提出期限":"Abgabefrist","優先度":"Priorität","メモ":"Notizen","課題を保存":"Aufgabe speichern","予定カレンダー":"Kalender","週表示":"Woche","月表示":"Monat","学習日誌":"Lerntagebuch","学習データ":"Lerndaten","テーマ":"Design","言語":"Sprache","通知":"Mitteilungen","日本語":"Japanisch"},
  "pt":{"ホーム":"Início","追加":"Adicionar","課題一覧":"Tarefas","設定":"Configurações","予定":"Agenda","日誌":"Diário","データ":"Dados","今日も、自分のペースで。":"Estude hoje no seu próprio ritmo.","課題を追加":"Adicionar tarefa","課題名":"Nome da tarefa","教科":"Matéria","提出期限":"Prazo","優先度":"Prioridade","メモ":"Notas","課題を保存":"Salvar tarefa","予定カレンダー":"Calendário","週表示":"Semana","月表示":"Mês","学習日誌":"Diário de estudos","学習データ":"Dados de estudo","テーマ":"Tema","言語":"Idioma","通知":"Notificações","日本語":"Japonês"},
  "it":{"ホーム":"Home","追加":"Aggiungi","課題一覧":"Attività","設定":"Impostazioni","予定":"Programma","日誌":"Diario","データ":"Dati","今日も、自分のペースで。":"Studia oggi al tuo ritmo.","課題を追加":"Aggiungi attività","課題名":"Nome attività","教科":"Materia","提出期限":"Scadenza","優先度":"Priorità","メモ":"Note","課題を保存":"Salva attività","予定カレンダー":"Calendario","週表示":"Settimana","月表示":"Mese","学習日誌":"Diario di studio","学習データ":"Dati di studio","テーマ":"Tema","言語":"Lingua","通知":"Notifiche","日本語":"Giapponese"},
  "ru":{"ホーム":"Главная","追加":"Добавить","課題一覧":"Задания","設定":"Настройки","予定":"Расписание","日誌":"Дневник","データ":"Данные","今日も、自分のペースで。":"Учитесь сегодня в своём темпе.","課題を追加":"Добавить задание","課題名":"Название задания","教科":"Предмет","提出期限":"Срок сдачи","優先度":"Приоритет","メモ":"Заметки","課題を保存":"Сохранить задание","予定カレンダー":"Календарь","週表示":"Неделя","月表示":"Месяц","学習日誌":"Дневник учёбы","学習データ":"Учебные данные","テーマ":"Тема","言語":"Язык","通知":"Уведомления","日本語":"Японский"},
  "ar":{"ホーム":"الرئيسية","追加":"إضافة","課題一覧":"المهام","設定":"الإعدادات","予定":"الجدول","日誌":"اليوميات","データ":"البيانات","今日も、自分のペースで。":"تعلّم اليوم بالوتيرة التي تناسبك.","課題を追加":"إضافة مهمة","課題名":"اسم المهمة","教科":"المادة","提出期限":"الموعد النهائي","優先度":"الأولوية","メモ":"ملاحظات","課題を保存":"حفظ المهمة","予定カレンダー":"التقويم","週表示":"أسبوع","月表示":"شهر","学習日誌":"يوميات الدراسة","学習データ":"بيانات الدراسة","テーマ":"السمة","言語":"اللغة","通知":"الإشعارات","日本語":"اليابانية"},
  "hi":{"ホーム":"होम","追加":"जोड़ें","課題一覧":"कार्य सूची","設定":"सेटिंग्स","予定":"कार्यक्रम","日誌":"डायरी","データ":"डेटा","今日も、自分のペースで。":"आज अपनी गति से पढ़ाई करें।","課題を追加":"कार्य जोड़ें","課題名":"कार्य का नाम","教科":"विषय","提出期限":"अंतिम तिथि","優先度":"प्राथमिकता","メモ":"नोट्स","課題を保存":"कार्य सहेजें","予定カレンダー":"कैलेंडर","週表示":"सप्ताह","月表示":"महीना","学習日誌":"अध्ययन डायरी","学習データ":"अध्ययन डेटा","テーマ":"थीम","भाषा":"भाषा","通知":"सूचनाएँ","日本語":"जापानी"},
  "id":{"ホーム":"Beranda","追加":"Tambah","課題一覧":"Daftar tugas","設定":"Pengaturan","予定":"Jadwal","日誌":"Jurnal","データ":"Data","今日も、自分のペースで。":"Belajar hari ini dengan ritme Anda sendiri.","課題を追加":"Tambah tugas","課題名":"Nama tugas","教科":"Mata pelajaran","提出期限":"Tenggat","優先度":"Prioritas","メモ":"Catatan","課題を保存":"Simpan tugas","予定カレンダー":"Kalender jadwal","週表示":"Minggu","月表示":"Bulan","学習日誌":"Jurnal belajar","学習データ":"Data belajar","テーマ":"Tema","Bahasa":"Bahasa","通知":"Notifikasi","日本語":"Bahasa Jepang"},
  "th":{"ホーム":"หน้าหลัก","เพิ่ม":"เพิ่ม","課題一覧":"รายการงาน","設定":"การตั้งค่า","予定":"กำหนดการ","日誌":"บันทึก","データ":"ข้อมูล","今日も、自分のペースで。":"วันนี้เรียนรู้ตามจังหวะของคุณเอง","課題を追加":"เพิ่มงาน","課題名":"ชื่องาน","教科":"วิชา","提出期限":"กำหนดส่ง","優先度":"ความสำคัญ","メモ":"บันทึกย่อ","課題を保存":"บันทึกงาน","予定カレンダー":"ปฏิทิน","週表示":"รายสัปดาห์","月表示":"รายเดือน","学習日誌":"บันทึกการเรียน","データ":"ข้อมูลการเรียน","テーマ":"ธีม","ภาษา":"ภาษา","通知":"การแจ้งเตือน","日本語":"ภาษาญี่ปุ่น"},
  "vi":{"ホーム":"Trang chủ","追加":"Thêm","課題一覧":"Danh sách nhiệm vụ","設定":"Cài đặt","予定":"Lịch trình","日誌":"Nhật ký","データ":"Dữ liệu","今日も、自分のペースで。":"Học hôm nay theo nhịp độ của riêng bạn.","課題を追加":"Thêm nhiệm vụ","課題名":"Tên nhiệm vụ","教科":"Môn học","提出期限":"Hạn chót","優先度":"Mức ưu tiên","メモ":"Ghi chú","課題を保存":"Lưu nhiệm vụ","予定カレンダー":"Lịch","週表示":"Tuần","月表示":"Tháng","学習日誌":"Nhật ký học tập","学習データ":"Dữ liệu học tập","テーマ":"Giao diện","言語":"Ngôn ngữ","通知":"Thông báo","日本語":"Tiếng Nhật"},
  "tr":{"ホーム":"Ana Sayfa","追加":"Ekle","課題一覧":"Görevler","設定":"Ayarlar","予定":"Program","日誌":"Günlük","データ":"Veriler","今日も、自分のペースで。":"Bugün kendi hızında çalış.","課題を追加":"Görev ekle","課題名":"Görev adı","教科":"Ders","提出期限":"Son tarih","Öncelik":"Öncelik","メモ":"Notlar","課題を保存":"Görevi kaydet","予定カレンダー":"Takvim","週表示":"Hafta","月表示":"Ay","学習日誌":"Çalışma günlüğü","学習データ":"Çalışma verileri","テーマ":"Tema","Dil":"Dil","通知":"Bildirimler","日本語":"Japonca"},
  "nl":{"ホーム":"Startpagina","追加":"Toevoegen","課題一覧":"Takenlijst","設定":"Instellingen","予定":"Planning","日誌":"Dagboek","データ":"Gegevens","今日も、自分のペースで。":"Leer vandaag in je eigen tempo.","課題を追加":"Taak toevoegen","課題名":"Taaknaam","教科":"Vak","提出期限":"Deadline","優先度":"Prioriteit","メモ":"Notities","課題を保存":"Taak opslaan","予定カレンダー":"Agenda","週表示":"Week","月表示":"Maand","学習日誌":"Studiedagboek","学習データ":"Studiegegevens","テーマ":"Thema","言語":"Taal","通知":"Meldingen","日本語":"Japans"},
  "pl":{"ホーム":"Strona główna","追加":"Dodaj","課題一覧":"Lista zadań","設定":"Ustawienia","予定":"Plan","日誌":"Dziennik","データ":"Dane","今日も、自分のペースで。":"Ucz się dziś we własnym tempie.","課題を追加":"Dodaj zadanie","課題名":"Nazwa zadania","教科":"Przedmiot","提出期限":"Termin","優先度":"Priorytet","メモ":"Notatki","課題を保存":"Zapisz zadanie","予定カレンダー":"Kalendarz","週表示":"Tydzień","月表示":"Miesiąc","学習日誌":"Dziennik nauki","学習データ":"Dane nauki","テーマ":"Motyw","言語":"Język","通知":"Powiadomienia","日本語":"Japoński"},
  "sv":{"ホーム":"Hem","追加":"Lägg till","課題一覧":"Uppgifter","設定":"Inställningar","予定":"Schema","日誌":"Dagbok","データ":"Data","今日も、自分のペースで。":"Studera i din egen takt idag.","課題を追加":"Lägg till uppgift","課題名":"Uppgiftens namn","教科":"Ämne","Deadline":"Deadline","Prioritet":"Prioritet","メモ":"Anteckningar","課題を保存":"Spara uppgift","予定カレンダー":"Kalender","週表示":"Vecka","月表示":"Månad","学習日誌":"Studiedagbok","学習データ":"Studiedata","Tema":"Tema","Språk":"Språk","通知":"Aviseringar","日本語":"Japanska"}
};

function stmLanguageOptions() {
  const select = $("languageSelect");
  if (!select) return;
  select.innerHTML = STM_LANGUAGES.map(l => `<option value="${l.code}">${l.name}</option>`).join("");
  const search = $("languageSearch");
  if (search) search.addEventListener("input", () => {
    const q = search.value.trim().toLocaleLowerCase();
    const current = select.value;
    const matches = STM_LANGUAGES.filter(l => `${l.name} ${l.search}`.toLocaleLowerCase().includes(q));
    select.innerHTML = matches.map(l => `<option value="${l.code}">${l.name}</option>`).join("");
    if (matches.some(l => l.code === current)) select.value = current;
    else if (matches.length) select.value = matches[0].code;
  });
  select.addEventListener("change", () => {
    settings.language = select.value;
    saveSettings();
    stmApplyLanguage();
    const lang = STM_LANGUAGES.find(l => l.code === settings.language);
    showToast(settings.language === "ja" ? "表示言語を日本語に設定しました。" : `${lang?.name || "Language"} に変更しました。細かな文章は一部日本語で表示されます。`);
  });
}

function stmCurrentDictionary() {
  const code = settings.language || "ja";
  if (code === "ja") return {};
  if (code === "en") return STM_TRANSLATIONS;
  return STM_CORE_TRANSLATIONS[code] || {};
}
function stmTranslateValue(value) {
  if (!value) return value;
  const dict = stmCurrentDictionary();
  let result = value;
  for (const [from, to] of Object.entries(dict).sort((a,b) => b[0].length-a[0].length)) {
    if (result === from) return to;
    if (from.length >= 4) result = result.split(from).join(to);
  }
  return result;
}
const stmOriginalText = new WeakMap();
const stmLastText = new WeakMap();
const stmOriginalAttr = new WeakMap();
const stmLastAttr = new WeakMap();
function stmApplyLanguage() {
  const language = settings.language || "ja";
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    const parent = node.parentElement;
    if (!parent || ["SCRIPT","STYLE"].includes(parent.tagName) || parent.closest("#languageSelect")) return;
    const current = node.nodeValue;
    const previousOutput = stmLastText.get(node);
    if (!stmOriginalText.has(node) || current !== previousOutput) stmOriginalText.set(node, current);
    const translated = stmTranslateValue(stmOriginalText.get(node));
    if (translated !== current) node.nodeValue = translated;
    stmLastText.set(node, translated);
  });
  document.querySelectorAll("input[placeholder],textarea[placeholder],button[aria-label],select option").forEach(el => {
    if (el.id === "languageSelect" || el.closest("#languageSelect")) return;
    const attr = el.hasAttribute("placeholder") ? "placeholder" : el.hasAttribute("aria-label") ? "aria-label" : el.tagName === "OPTION" ? "textContent" : null;
    if (!attr) return;
    const current = attr === "textContent" ? el.textContent : el.getAttribute(attr);
    let originals = stmOriginalAttr.get(el);
    if (!originals) { originals = {}; stmOriginalAttr.set(el, originals); }
    let outputs = stmLastAttr.get(el);
    if (!outputs) { outputs = {}; stmLastAttr.set(el, outputs); }
    if (!(attr in originals) || current !== outputs[attr]) originals[attr] = current;
    const translated = stmTranslateValue(originals[attr]);
    if (translated !== current) {
      if (attr === "textContent") el.textContent = translated;
      else el.setAttribute(attr, translated);
    }
    outputs[attr] = translated;
  });
  const toggle = $("navToggle");
  if (toggle) toggle.setAttribute("aria-label", language === "en" ? (toggle.getAttribute("aria-expanded") === "true" ? "Collapse menu" : "Expand menu") : (toggle.getAttribute("aria-expanded") === "true" ? "メニューを折りたたむ" : "メニューを展開"));
  const select = $("languageSelect");
  if (select && Array.from(select.options).some(o => o.value === language)) select.value = language;
}

stmLanguageOptions();
const stmLanguageObserver = new MutationObserver(() => {
  if (settings.language && settings.language !== "ja") stmApplyLanguage();
});
stmLanguageObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
stmApplyLanguage();