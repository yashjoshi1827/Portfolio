package dev.yash.portfolio;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;

import java.time.*;
import java.time.temporal.TemporalAdjusters;

public final class Studio extends Activity {
 int INK,PANEL,CYAN,TEXT;
 boolean light;
 EditText phoneKey;
 int tone(int night,int day){return light?day:night;}
 void palette(){
  Surface.theme(light);
  INK=Surface.BACK;PANEL=Surface.CARD;CYAN=Surface.MINT;TEXT=Surface.LIGHT;
  getWindow().setStatusBarColor(INK);getWindow().setNavigationBarColor(INK);
  int flags=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
  View decor=getWindow().getDecorView();
  decor.setSystemUiVisibility(light?decor.getSystemUiVisibility()|flags:decor.getSystemUiVisibility()&~flags);
 }
 void pageTheme(){
  if(web!=null)web.evaluateJavascript("window.studioTheme && window.studioTheme('"+(light?"light":"dark")+"')",null);
 }
 void toggleTheme(){
  light=!light;prefs.edit().putBoolean("light",light).apply();palette();
  if(web!=null){
   root.setBackgroundColor(INK);root.removeViewAt(0);root.removeView(nav);
   header();navigation();pageTheme();return;
  }
  int offset=scroll.getScrollY();
  String value=phoneKey==null?"":phoneKey.getText().toString();
  render();if(phoneKey!=null)phoneKey.setText(value);
  ScrollView current=scroll;current.post(()->current.scrollTo(0,offset));
 }
 void iconButton(LinearLayout parent,String kind,String description,View.OnClickListener tap){
  FrameLayout hit=new FrameLayout(this);hit.setFocusable(true);hit.setContentDescription(description);
  hit.addView(new Surface.Icon(this,kind,TEXT),new FrameLayout.LayoutParams(dp(23),dp(23),Gravity.CENTER));
  hit.setOnClickListener(tap);Surface.press(hit);parent.addView(hit,new LinearLayout.LayoutParams(dp(46),dp(48)));
 }
 void sectionMenu(View anchor){
  PopupMenu menu=new PopupMenu(new android.view.ContextThemeWrapper(this,light?android.R.style.Theme_Material_Light:android.R.style.Theme_Material),anchor);
  String[][] entries={
   {"Habits","Home"},{"Habit grid","tools/grid"},{"Progress","tools/insights"},
   {"Workspace","workspace"},{"Projects","workspace/projects"},{"Notes","workspace/notes"},{"Study Material","workspace/material"},{"Software","workspace/software"},{"Articles","workspace/articles"},
   {"Project journal","workspace/journal"},{"Writing notebook","workspace/writing"},{"Files & gallery","workspace/files"},{"Goals & reminders","workspace/goals"},{"Announcements","workspace/announcements"},{"Setup & export","workspace/settings"},
   {"Overview","home"},{"Portfolio projects","Projects"},{"Published articles","notes"},{"Updates","updates"},{"Gallery","gallery"},{"Reading library","Library"},{"Devices & sync","Connect"}
  };
  for(String[] row:entries)menu.getMenu().add(row[0]).setOnMenuItemClickListener(item->{
   if(Character.isUpperCase(row[1].charAt(0)))go(row[1]);else openAdvanced(row[1]);return true;
  });
  menu.show();
 }
 LinearLayout body,nav; ScrollView scroll; SharedPreferences prefs;
 WebFiles files;
 JSONObject catalog,feed=new JSONObject(),state;  String screen="Home",project="",revision="",status="",store="notes",uploadProject=""; boolean pending=false,shown=false;volatile boolean keepLayout=false;
 ExecutorService pool=Executors.newSingleThreadExecutor(); Handler handler=new Handler(Looper.getMainLooper());
 final Runnable tick=new Runnable(){public void run(){if(web!=null&&paired()&&webRenewAt>0&&SystemClock.elapsedRealtime()>=webRenewAt)openSession(web,null);else refresh();handler.postDelayed(this,30000);}};
 interface Task {void run() throws Exception;}
 static byte[] bytes(InputStream in)throws IOException{try(InputStream src=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){copy(src,out);return out.toByteArray();}}
 static void copy(InputStream src,OutputStream out)throws IOException{byte[] b=new byte[65536];int n;while((n=src.read(b))!=-1)out.write(b,0,n);}
 static JSONObject obj(String s){try{return new JSONObject(s);}catch(Exception e){return new JSONObject();}}
 static JSONArray arr(JSONObject o,String k){JSONArray a=o==null?null:o.optJSONArray(k);return a==null?new JSONArray():a;}
 static String join(JSONArray a){StringBuilder s=new StringBuilder();for(int i=0;i<a.length();i++){if(i>0)s.append("  ·  ");s.append(a.optString(i));}return s.toString();}
 public void onCreate(Bundle b){super.onCreate(b);prefs=getSharedPreferences("studio",MODE_PRIVATE);
 if(prefs.contains("key")){prefs.edit().remove("key").apply();android.webkit.CookieManager.getInstance().removeAllCookies(null);}
 light=prefs.getBoolean("light",(getResources().getConfiguration().uiMode&android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_NO);
 palette();
 try{files=new WebFiles(this,origin());catalog=obj(new String(bytes(getAssets().open("portfolio.json")),"UTF-8"));feed=obj(prefs.getString("feed","{}"));if(prefs.contains("catalog"))catalog=obj(prefs.getString("catalog","{}"));}catch(Exception e){throw new IllegalStateException(e);}
 if(b!=null){screen=b.getString("screen","Home");project=b.getString("project","");store=b.getString("store","notes");advancedRoute=b.getString("route","home");advancedParent=b.getString("parent","Home");}
 render();if(b==null)receiveScreen(getIntent());}
 private void receiveScreen(Intent intent){
  Uri uri=intent.getData();if(uri==null||!origin().equals(uri.getScheme()+"://"+uri.getEncodedAuthority())||!"/mobile/open".equals(uri.getPath()))return;
  String value=uri.getQueryParameter("view");if(value==null)return;
  if(value.matches("project/[a-z0-9-]+")){project=value.substring(8);if(selected().has("name"))go("Detail");return;}
  if(value.equals("home")){go("Home");return;}if(value.equals("projects")){go("Projects");return;}if(value.equals("gallery")){openAdvanced("gallery");return;}
  if(value.matches("(notes|updates|workspace(/(journal|writing|projects|notes|material|software|articles|files|goals|announcements|settings))?|tools/(today|grid|insights|notebook|settings|notes|projects|articles|material|software))")){
   advancedParent=value.startsWith("workspace")||value.startsWith("tools")?"Workspace":"Library";advancedRoute=value;go("Advanced");
  }
 }
 protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);b.putString("screen",screen);b.putString("project",project);b.putString("store",store);b.putString("route",advancedRoute);b.putString("parent",advancedParent);}
 protected void onDestroy(){handler.removeCallbacks(tick);if(files!=null)files.closeChannel();if(web!=null){if(web.getParent() instanceof ViewGroup)((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}pool.shutdown();super.onDestroy();}
 protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);receiveScreen(intent);}
 protected void onResume(){super.onResume();shown=true;handler.post(tick);}protected void onPause(){shown=false;handler.removeCallbacks(tick);super.onPause();}
 int dp(float x){return (int)(getResources().getDisplayMetrics().density*x+.5f);}
 void notifyUser(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 volatile long renewAt=0,webRenewAt=0;
 String accessToken="";
 boolean paired(){return prefs.contains(DeviceVault.SLOT);}
 void unlink(){
  prefs.edit().remove(DeviceVault.SLOT).apply();accessToken="";renewAt=0;state=null;revision="";
  runOnUiThread(()->android.webkit.CookieManager.getInstance().removeAllCookies(null));
 }
 JSONObject authorizeDevice(String action,String credential)throws Exception{
  HttpURLConnection c=connection(origin()+"/api/portfolio?action="+action,"POST",false);
  try{
   c.setRequestProperty("Authorization","Bearer "+credential);
   c.setDoOutput(true);c.setFixedLengthStreamingMode(0);c.getOutputStream().close();
   if(c.getResponseCode()==401){
    if(action.equals("device-refresh"))unlink();
    throw new IOException("Pairing expired or revoked. Get a new code from the website.");
   }
   if(c.getResponseCode()!=200)throw new IOException("Could not reach Drive. Check the website and retry.");
   JSONObject data=new JSONObject(new String(bytes(c.getInputStream()),"UTF-8"));
   if(action.equals("device-exchange"))DeviceVault.save(prefs,data.getString("deviceKey"));
   accessToken=data.getString("token");
   renewAt=SystemClock.elapsedRealtime()+600000L;
   return data;
  }finally{c.disconnect();}
 }
 String access()throws Exception{
  if(SystemClock.elapsedRealtime()>=renewAt)authorizeDevice("device-refresh",DeviceVault.read(prefs));
  return accessToken;
 }
 String origin(){return "https://yashjoshiportfolio-zeta.vercel.app";}
 void async(Task task){runTask(false,task);}
 void runTask(boolean background,Task task){if(pending){notifyUser("A sync is in progress.");return;}pending=true;pool.execute(()->{String err="";try{task.run();}catch(Exception e){err=e.getMessage()==null?"Request failed":e.getMessage();}final String message=err;runOnUiThread(()->{pending=false;if(isFinishing()||isDestroyed())return;if(!message.isEmpty()){status=message;if(!background)notifyUser(message);}if(background&&screen.equals("Connect")||background&&!message.isEmpty()&&state!=null||keepLayout||screen.equals("Advanced")||screen.equals("Connect")&&!message.isEmpty()){keepLayout=false;return;}int y=scroll.getScrollY();render();scroll.post(()->scroll.scrollTo(0,y));});});}
 HttpURLConnection connection(String url,String method,boolean owner)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setRequestMethod(method);c.setConnectTimeout(12000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(false);if(owner&&paired()&&url.startsWith(origin()+"/"))c.setRequestProperty("Authorization","Bearer "+access());return c;}
 JSONObject api(String action,String method,JSONObject data)throws Exception{HttpURLConnection c=connection(origin()+"/api/portfolio?action="+action,method,true);try{if(data!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes("UTF-8"));}}
 if(c.getResponseCode()/100!=2){if(c.getResponseCode()==401){renewAt=0;}if(c.getResponseCode()==409)throw new IOException("Another device saved first. Refresh the workspace and reopen this entry.");throw new IOException("Server "+c.getResponseCode()+". Check your connection and owner session.");}return new JSONObject(new String(bytes(c.getInputStream()),"UTF-8"));}finally{c.disconnect();}}
 long catalogChecked;String catalogTag="";
 void refreshCatalog(){if(System.currentTimeMillis()-catalogChecked<300000)return;catalogChecked=System.currentTimeMillis();HttpURLConnection c=null;
  try{c=connection(origin()+"/studio-catalog.json","GET",false);if(!catalogTag.isEmpty())c.setRequestProperty("If-None-Match",catalogTag);if(c.getResponseCode()!=200)return;JSONObject data=new JSONObject(new String(bytes(c.getInputStream()),"UTF-8"));if(data.optJSONObject("profile")==null||data.optJSONArray("projects")==null||data.optJSONArray("skills")==null||data.optJSONObject("paths")==null)return;catalog=data;prefs.edit().putString("catalog",data.toString()).apply();String tag=c.getHeaderField("ETag");if(tag!=null)catalogTag=tag;}catch(Exception ignored){}finally{if(c!=null)c.disconnect();}}
 void fetchState()throws Exception{JSONObject all=api("state","GET",null);state=all.getJSONObject("state");revision=all.getString("revision");}
 void push(JSONObject next)throws Exception{JSONObject result=api("state","PUT",new JSONObject().put("revision",revision).put("state",next));revision=result.getString("revision");state=next;status="Saved to Drive";}
 void refresh(){if(pending||origin().isEmpty()||!shown||screen.equals("Connect")||screen.equals("Advanced")||isFinishing())return;runTask(true,()->{String old=revision;JSONObject fresh=api("public","GET",null);boolean same=feed.toString().equals(fresh.toString());feed=fresh;prefs.edit().putString("feed",fresh.toString()).apply();if(paired())fetchState();else if(state!=null)state=null;refreshCatalog();keepLayout=same&&old.equals(revision);status="Synced "+java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new Date());});}
 void go(String name){boolean leavingLive=web!=null;
 if(web!=null&&!allowExit){final WebView active=web;active.evaluateJavascript("Boolean(localStorage.getItem('studio-drive-dirty'))",dirty->{if(web!=active)return;if("true".equals(dirty)){new AlertDialog.Builder(this).setTitle("Changes waiting to sync").setMessage("Stay here until Drive confirms the save, or leave your draft on this device and sync it next time.").setNegativeButton("Stay here",null).setPositiveButton("Leave with local draft",(dlg,which)->leaveLive(name)).show();}else leaveLive(name);});return;}
 if(web!=null){files.closeChannel();web.stopLoading();if(web.getParent() instanceof ViewGroup)((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}screen=name;render();if(!name.equals("Advanced")&&android.animation.ValueAnimator.areAnimatorsEnabled()){content.setAlpha(.5f);content.setTranslationY(dp(12));content.animate().alpha(1).translationY(0).setDuration(280).setInterpolator(new android.view.animation.DecelerateInterpolator()).start();}if(leavingLive)refresh();}
 boolean allowExit;
 void leaveLive(String name){allowExit=true;try{go(name);}finally{allowExit=false;}}
 LinearLayout root,content;
 TextView connectionStatus;
 final String[] tabs={"Habits","Projects","Notes","Library","More"};
 String section(){if(screen.equals("Home"))return "Home";if(screen.equals("Detail"))return "Projects";if(screen.equals("Advanced"))return advancedParent;return screen;}
 android.graphics.drawable.Drawable panel(int fill,int stroke,int radius){return Surface.panel(fill,stroke,radius,getResources().getDisplayMetrics().density);}
 TextView type(String value,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(value);t.setTextColor(color);t.setTextSize(size);t.setTypeface(Typeface.create(bold?"sans-serif-medium":"sans-serif",0));t.setIncludeFontPadding(false);return t;}
 TextView text(String value,int size,int color){TextView t=type(value,size,color,false);t.setLineSpacing(dp(2),1);t.setPadding(0,dp(5),0,dp(5));body.addView(t);return t;}
 void title(String value){TextView h=text(value,29,TEXT);h.setTypeface(Typeface.create("sans-serif-medium",0));h.setPadding(0,dp(6),0,dp(12));}
 void label(String value){TextView t=text(value,12,CYAN);t.setLetterSpacing(.08f);t.setTypeface(Typeface.MONOSPACE);t.setPadding(0,dp(14),0,dp(5));}
 LinearLayout card(LinearLayout parent){LinearLayout box=new LinearLayout(this);box.setOrientation(1);box.setPadding(dp(16),dp(13),dp(16),dp(14));box.setBackground(panel(Surface.CARD,Surface.EDGE,14));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(10);parent.addView(box,lp);return box;}
 Button button(LinearLayout parent,String s,Runnable action){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(15);b.setTextColor(TEXT);b.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);b.setPadding(dp(15),dp(9),dp(15),dp(9));b.setMinHeight(dp(46));b.setMinimumHeight(dp(46));Surface.press(b);b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x4471ecc2),panel(tone(0xff232636,0xffffffff),Surface.EDGE,9),null));b.setOnClickListener(v->action.run());LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(parent.getOrientation()==1?-1:-2,-2);lp.topMargin=dp(4);lp.bottomMargin=dp(4);parent.addView(b,lp);return b;}
 void btn(String s,Runnable r){button(body,s,r);}
 void link(String route){startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(origin()+"/#"+route)));}
 int gutter(){return dp(Math.max(16,Math.round(getResources().getConfiguration().screenWidthDp*.042f)));}
 void render(){
  root=new LinearLayout(this);root.setOrientation(1);root.setBackgroundColor(INK);setContentView(root);
  phoneKey=null;header();
  content=new LinearLayout(this);content.setOrientation(1);root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
  scroll=new ScrollView(this);scroll.setVerticalScrollBarEnabled(false);body=new LinearLayout(this);body.setOrientation(1);
  if(screen.equals("Advanced")){content.addView(body,new LinearLayout.LayoutParams(-1,-1));}else{body.setPadding(gutter(),dp(12),gutter(),dp(22));scroll.addView(body);content.addView(scroll);Surface.revealOnScroll(scroll,body,dp(15));}
  switch(screen){case "Notes":notes();break;case "Projects":projects();break;case "Detail":detail();break;case "Library":shelf(null);break;case "Connect":connect();break;case "Advanced":advanced();break;case "More":case "Workspace":workspace();break;default:home();}
  navigation();
 }
 void header(){
  LinearLayout bar=new LinearLayout(this);bar.setPadding(gutter(),dp(5),gutter()-dp(10),dp(5));bar.setGravity(Gravity.CENTER_VERTICAL);root.addView(bar,0);
  JSONObject identity=feed.optJSONObject("profile");
  String displayName=identity==null?"Yash Joshi":identity.optString("name","Yash Joshi");
  String photo=identity==null?"":identity.optString("photo","");
  String[] names=displayName.trim().split(" +");
  TextView mark=type((names[0].substring(0,1)+(names.length>1?names[names.length-1].substring(0,1):"")).toUpperCase(Locale.ROOT),17,CYAN,true);mark.setGravity(Gravity.CENTER);mark.setBackground(panel(tone(0xff183a37,0xffd9f6e9),CYAN,8));View badge=mark;
  if(photo.startsWith("data:image/jpeg;base64,"))try{
   byte[] bytes=android.util.Base64.decode(photo.substring(photo.indexOf(',')+1),0);
   Bitmap image=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
   if(image!=null){ImageView avatar=new ImageView(this);avatar.setImageBitmap(image);avatar.setBackground(panel(INK,CYAN,20));avatar.setClipToOutline(true);badge=avatar;}
  }catch(Exception ignored){}
  badge.setOnClickListener(v->openAdvanced(paired()?"workspace/profile":"home"));
  badge.setContentDescription("Profile");bar.addView(badge,new LinearLayout.LayoutParams(dp(40),dp(40)));
  TextView brand=type(displayName,17,TEXT,true);brand.setOnClickListener(v->openAdvanced(paired()?"workspace/profile":"home"));brand.setSingleLine();brand.setEllipsize(android.text.TextUtils.TruncateAt.END);brand.setPadding(dp(10),0,0,0);bar.addView(brand,new LinearLayout.LayoutParams(0,-2,1));
  connectionStatus=type(paired()?"Admin":"Connect",13,CYAN,true);connectionStatus.setGravity(Gravity.CENTER);connectionStatus.setPadding(dp(9),0,dp(9),0);connectionStatus.setBackground(panel(tone(0xff183a37,0xffd9f6e9),tone(0xff3e796c,0xff98d8c2),18));Surface.press(connectionStatus);connectionStatus.setOnClickListener(v->go("Connect"));connectionStatus.setContentDescription("Devices and sync");bar.addView(connectionStatus,new LinearLayout.LayoutParams(-2,dp(44)));
  iconButton(bar,light?"Moon":"Sun",light?"Switch to dark mode":"Switch to light mode",v->toggleTheme());
  iconButton(bar,"Menu","All sections",this::sectionMenu);
 }
 void navigation(){
  nav=new LinearLayout(this);nav.setPadding(dp(2),dp(5),dp(2),dp(4));nav.setBackgroundColor(tone(0xff14151e,0xffffffff));root.addView(nav);
  for(String s:tabs){boolean active=s.equals(section())||s.equals("Habits")&&section().equals("Home");int color=active?CYAN:Surface.MUTED;LinearLayout tab=new LinearLayout(this);tab.setOrientation(1);tab.setGravity(Gravity.CENTER);if(active)tab.setBackground(panel(tone(0xff183a37,0xffd9f6e9),0,13));Surface.press(tab);tab.setOnClickListener(v->go(s.equals("Habits")?"Home":s));tab.setSelected(active);tab.setFocusable(true);tab.setContentDescription(s);tab.addView(new Surface.Icon(this,s,color),new LinearLayout.LayoutParams(dp(24),dp(24)));TextView name=type(s,11,color,active);name.setGravity(Gravity.CENTER);name.setSingleLine();name.setAutoSizeTextTypeUniformWithConfiguration(9,12,1,android.util.TypedValue.COMPLEX_UNIT_SP);tab.addView(name,new LinearLayout.LayoutParams(-1,dp(20)));nav.addView(tab,new LinearLayout.LayoutParams(0,dp(56),1));
   if(active&&android.animation.ValueAnimator.areAnimatorsEnabled()){tab.setAlpha(.58f);tab.setTranslationY(dp(4));tab.animate().alpha(1).translationY(0).setDuration(240).start();}}
 }
 void home(){
  label("PRODUCTIVITY");title("Habits");
  LocalDate date=LocalDate.now();

  if(!paired()){
   text("Connect your owner account to see your private habits and progress.",16,Surface.MUTED);
   btn("Connect Android",()->go("Connect"));
   btn("View portfolio",()->openAdvanced("home"));return;
  }
  if(state==null){text(status.isEmpty()?"Loading habits…":status,16,Surface.MUTED);btn("Refresh",this::refresh);btn("Reconnect Drive in browser",()->link("workspace/settings"));return;}
  JSONArray habits=arr(state.optJSONObject("tracker"),"habits");
  LinearLayout page=body;
  LinearLayout overview=card(page);
  overview.setBackground(panel(tone(0xff202333,0xffffffff),tone(0xff383948,0xffc6d9ee),14));
  Surface.Summary chart=new Surface.Summary(this,habits,date);
  overview.addView(chart,new LinearLayout.LayoutParams(-1,dp(Math.min(220,Math.max(126,getResources().getConfiguration().screenWidthDp/4)))));
  for(String frequency:new String[]{"daily","weekly"}){
   String today=date.toString();
   String period=frequency.equals("weekly")?date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString():today;
   body=card(page);
   int total=0,done=0;
   ArrayList<JSONObject> list=new ArrayList<>();
   for(int i=0;i<habits.length();i++){
    JSONObject h=habits.optJSONObject(i);
    if(!frequency.equals(h.optString("freq"))||!h.optString("archived").isEmpty()||!h.optString("stopped").isEmpty()||h.optString("start").compareTo(today)>0)continue;
    list.add(h);total++;if(h.optJSONObject("checks").has(period))done++;
   }
   text((frequency.equals("weekly")?"This week":"Today")+"    "+done+" / "+total,19,TEXT);
   ProgressBar bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
   bar.setMax(Math.max(total,1));bar.setProgress(done,android.animation.ValueAnimator.areAnimatorsEnabled());bar.setProgressTintList(android.content.res.ColorStateList.valueOf(CYAN));body.addView(bar);
   for(JSONObject h:list){
    boolean complete=h.optJSONObject("checks").has(period);
    String name=h.optString("name");
    if(h.optBoolean("streak")){
     LocalDate cursor=LocalDate.parse(period);int step=frequency.equals("weekly")?7:1,count=0;
     if(!complete)cursor=cursor.minusDays(step);
     while(h.optJSONObject("checks").has(cursor.toString())){count++;cursor=cursor.minusDays(step);}
     name+="  ·  "+count+(step==7?" wk":" day")+" streak";
    }
    final String identity=h.optString("id");
    Button item=button(body,(complete?"✓   ":"○   ")+name,()->checkHabit(identity,period,today));
    item.setTextColor(complete?CYAN:TEXT);
    item.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x4471ecc2),
        panel(complete?tone(0xff183a37,0xffd9f6e9):tone(0xff212332,0xfff3f7fd),complete?tone(0xff3e796c,0xff98d8c2):Surface.EDGE,9),null));
    item.setContentDescription(name+(complete?", complete":", pending"));
   }
   body=page;
  }
  Button add=button(body,"＋ Add or edit habits",()->openAdvanced("tools/today"));
  add.setTextColor(INK);add.setBackground(panel(CYAN,0,9));add.setGravity(Gravity.CENTER);
  btn("Habit grid",()->openAdvanced("tools/grid"));btn("Progress",()->openAdvanced("tools/insights"));
  label("WORKSPACE");collections();
 }
 void collections(){
  btn("Projects",()->openAdvanced("workspace/projects"));btn("Notes",()->openAdvanced("workspace/notes"));
  btn("Study Material",()->openAdvanced("workspace/material"));btn("Software",()->openAdvanced("workspace/software"));btn("Articles",()->openAdvanced("workspace/articles"));
 }
 void checkHabit(String identity,String period,String today){
  async(()->{
   JSONObject next=new JSONObject(state.toString());JSONArray rows=next.getJSONObject("tracker").getJSONArray("habits");
   for(int i=0;i<rows.length();i++){
    JSONObject h=rows.getJSONObject(i);
    if(!identity.equals(h.optString("id"))||!h.optString("archived").isEmpty())continue;
    JSONObject checks=h.getJSONObject("checks");
    if(checks.has(period))checks.remove(period);else checks.put(period,today);
    push(next);return;
   }
  });
 }
 void notes(){
  title("Notes");btn("Subjects and units",()->openAdvanced("workspace/notes"));
  btn("Writing notebook",()->openAdvanced("workspace/writing"));btn("Articles",()->openAdvanced("workspace/articles"));
 }
 JSONArray projectRows(){
  JSONArray base=arr(catalog,"projects");
  if(!feed.has("projectCatalog"))return base;
  JSONArray result=new JSONArray();
  JSONArray visible=arr(feed,"projectCatalog");
  for(int i=0;i<visible.length();i++){
   JSONObject item=visible.optJSONObject(i);
   if(item==null)continue;
   JSONObject row=new JSONObject();
   for(int j=0;j<base.length();j++)if(base.optJSONObject(j).optString("id").equals(item.optString("id")))row=obj(base.optJSONObject(j).toString());
   try{
    row.put("id",item.getString("id"));row.put("name",item.getString("name"));row.put("summary",item.optString("summary"));
    result.put(row);
   }catch(JSONException ignored){}
  }
  return result;
 }
 JSONObject selected(){
  JSONArray list=projectRows();
  for(int i=0;i<list.length();i++)if(list.optJSONObject(i).optString("id").equals(project))return list.optJSONObject(i);
  return new JSONObject();
 }
 void projects(){
  title("Projects");
  if(paired()){
   btn("Manage projects and files",()->openAdvanced("workspace/projects"));
   btn("Project journal",()->openAdvanced("workspace/journal"));
   if(state!=null){
    JSONArray groups=arr(state.optJSONObject("tracker"),"groups");
    for(int i=0;i<groups.length();i++){
     JSONObject group=groups.optJSONObject(i);
     if(group==null||!"Projects".equals(group.optString("kind"))||group.optBoolean("removed"))continue;
     String id=group.optString("id");
     boolean present=false;JSONArray visible=projectRows();
     for(int j=0;j<visible.length();j++)if(id.equals(visible.optJSONObject(j).optString("id")))present=true;
     if(!present)btn(group.optString("name")+" · Journal",()->openAdvanced("workspace/journal?project="+Uri.encode(id)));
    }
   }
  }
  JSONArray list=projectRows();LinearLayout page=body;
  for(int i=0;i<list.length();i++){
   JSONObject p=list.optJSONObject(i);body=card(page);label(p.optString("category","Project"));
   btn(p.optString("name"),()->{project=p.optString("id");go("Detail");});
   text(p.optString("summary"),15,Surface.MUTED);body=page;
  }
 }
 void detail(){
  JSONObject p=selected();
  if(!p.has("name")){title("Project unavailable");btn("Projects",()->go("Projects"));return;}
  if(paired()){
   btn("Project journal",()->openAdvanced("workspace/journal?project="+project));
   btn("Edit project and files",()->openAdvanced("workspace/projects?group="+project));
  }
  title(p.optString("name"));text(p.optString("summary"),17,TEXT);if(p.has("details")){label("SYSTEM ARCHITECTURE");text(join(catalog.optJSONObject("paths").optJSONArray(project)),16,CYAN);label("IMPLEMENTATION");JSONArray a=arr(p,"details");for(int i=0;i<a.length();i++)text(a.optString(i),16,TEXT);text(p.optString("stack"),15,CYAN);}JSONArray published=arr(feed,"logs");for(int i=0;i<published.length();i++){JSONObject entry=published.optJSONObject(i).optJSONObject("published");if(entry!=null&&project.equals(entry.optString("project"))){label(entry.optString("at").split("T")[0]);text(entry.optString("title"),18,TEXT);text(entry.optString("results",entry.optString("work")),15,Surface.MUTED);}}shelf(project);}
 String id(){return UUID.randomUUID().toString();} String now(){return Instant.now().toString();}
 JSONArray records(JSONObject s,String kind)throws Exception{return s.getJSONObject("records").getJSONArray(kind);}
 void shelf(String filter){title(filter==null?"Reading library":"Project documents");if(filter==null){btn("Articles & writing",()->openAdvanced("notes"));btn("Gallery · reels and documents",()->openAdvanced("gallery"));}boolean admin=paired()&&state!=null;JSONArray files=admin?arr(state.optJSONObject("records"),"files"):arr(feed,"pdfs");int count=0;
 for(int i=0;i<files.length();i++){JSONObject f=files.optJSONObject(i);if(f.optBoolean("_deleted")||(admin&&!f.optBoolean("gallery"))||(filter!=null&&!filter.equals(f.optString("project"))))continue;count++;text(f.optString("name"),19,TEXT);label(f.optString("progress","Saved"));btn("Read PDF",()->openPdf(f.optString("id"),admin));if(admin){btn("Change progress",()->choose("Reading progress",new String[]{"Saved","Reading","Finished"},v->fileChange(f,"progress",v)));btn(f.optBoolean("shared")?"Make private":"Publish to viewers",()->new AlertDialog.Builder(this).setMessage("Change viewer access to this PDF?").setNegativeButton("Cancel",null).setPositiveButton("Confirm",(d,w)->fileChange(f,"shared",!f.optBoolean("shared"))).show());}}
 if(count==0)text("No documents in this collection yet.",16,TEXT);if(admin)btn("Add files",()->openAdvanced(filter==null?"workspace/articles":"workspace/projects?group="+filter));if(filter==null){label("PUBLISHED ARTICLES");JSONArray notes=arr(feed,"notes");for(int i=0;i<notes.length();i++){JSONObject p=notes.optJSONObject(i).optJSONObject("published");if(p!=null){text(p.optString("title"),19,TEXT);text(p.optString("markdown"),15,TEXT);}}}}
 interface Choice{void selected(String value);}
 void choose(String title,String[] items,Choice cb){new AlertDialog.Builder(this).setTitle(title).setItems(items,(d,i)->cb.selected(items[i])).show();}
 void fileChange(JSONObject file,String key,Object value){async(()->{JSONObject next=new JSONObject(state.toString());JSONArray rows=records(next,"files");for(int i=0;i<rows.length();i++)if(rows.getJSONObject(i).optString("id").equals(file.optString("id")))rows.getJSONObject(i).put(key,value);push(next);});}
 protected void onActivityResult(int code,int result,Intent data){super.onActivityResult(code,result,data);if(code==31){files.deliver(result==RESULT_OK&&data!=null?data.getData():null);return;}if(code==21){if(fileCallback!=null){
  if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){ClipData clip=data.getClipData();Uri[] items=new Uri[clip.getItemCount()];for(int i=0;i<items.length;i++)items[i]=clip.getItemAt(i).getUri();fileCallback.onReceiveValue(items);}
  else fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}fileCallback=null;return;}}
 void openPdf(String key,boolean admin){if(pending)return;async(()->{HttpURLConnection c=connection(origin()+"/api/portfolio?action="+(admin?"attachment":"pdf")+"&id="+Uri.encode(key),"GET",admin);File f=File.createTempFile("reading",".pdf",getCacheDir());try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(f)){copy(in,out);}finally{c.disconnect();}runOnUiThread(()->reader(f));});}
 void reader(File f){try{ParcelFileDescriptor fd=ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);PdfRenderer reader=new PdfRenderer(fd);Dialog d=new Dialog(this);LinearLayout box=new LinearLayout(this);box.setOrientation(1);ImageView image=new ImageView(this);box.addView(image,new LinearLayout.LayoutParams(-1,0,1));LinearLayout controls=new LinearLayout(this);box.addView(controls);final int[] page={0};Runnable display=()->{try(PdfRenderer.Page p=reader.openPage(page[0])){int width=Math.min(1600,getResources().getDisplayMetrics().widthPixels),height=Math.max(1,Math.min(2300,width*p.getHeight()/Math.max(1,p.getWidth())));Bitmap b=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);b.eraseColor(-1);p.render(b,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);image.setImageBitmap(b);d.setTitle("Page "+(page[0]+1)+" / "+reader.getPageCount());}};button(controls,"Previous",()->{if(page[0]>0){page[0]--;display.run();}});button(controls,"Next",()->{if(page[0]+1<reader.getPageCount()){page[0]++;display.run();}});button(controls,"Close",()->d.dismiss());d.setContentView(box);d.setOnDismissListener(x->{reader.close();try{fd.close();}catch(Exception ignored){}f.delete();});d.show();d.getWindow().setLayout(-1,-1);display.run();}catch(Exception e){f.delete();notifyUser("Could not open PDF.");}}
 void connect(){title("Devices & sync");LinearLayout page=body;body=card(page);label("CONNECTED PORTFOLIO");text("yashjoshiportfolio-zeta.vercel.app",20,TEXT);text(paired()?"Owner workspace linked":"Viewer access",15,CYAN);text(status.isEmpty()?"Live data refreshes while the app is open.":status,14,Surface.MUTED);body=page;
  btn("Drive folders and recovery",()->link("workspace/settings"));if(paired()){
   text("Paired securely. Your session renews automatically when online.",15,Surface.MUTED);
   btn("View as visitor",()->openAdvanced("preview"));
   btn("Disconnect this phone",()->{if(pending)return;unlink();status="Viewer access";render();});return;
  }
  label("OWNER ACCESS");btn("Get a pairing code",()->link("workspace/settings"));
  text("Sign in on the website, choose Connect Android in Setup & export and paste the one-time code within 10 minutes.",15,Surface.MUTED);
  EditText key=new EditText(this);phoneKey=key;key.setTextColor(TEXT);key.setHintTextColor(Surface.MUTED);key.setHint("One-time code");key.setSingleLine(true);key.setInputType(129);key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);key.setSaveEnabled(false);body.addView(key);
  btn("Link workspace",()->{String value=key.getText().toString().trim();if(value.isEmpty()){key.setError("Enter the pairing code");return;}if(pending)return;
   async(()->{authorizeDevice("device-exchange",value);status="Owner workspace linked";
    runOnUiThread(()->{key.setText("");if(screen.equals("Connect")){screen="Home";render();}});
    fetchState();
   });
  });
 }
   void workspace(){
  title("Workspace");collections();
  if(paired()){btn("View as visitor",()->openAdvanced("preview"));btn("Edit profile",()->openAdvanced("workspace/profile"));}
  btn("Gallery",()->openAdvanced("gallery"));
  btn("Dashboard",()->openAdvanced("workspace"));
  btn("Public portfolio",()->openAdvanced("home"));btn("Device connection",()->go("Connect"));
 }
 String advancedParent="Home",advancedRoute="";WebView web;PermissionRequest mediaRequest;ValueCallback<Uri[]> fileCallback;
 void openAdvanced(String route){if(origin().isEmpty()){go("Connect");return;}advancedParent=section();advancedRoute=route;go("Advanced");}
 void advanced(){web=new WebView(this);web.setBackgroundColor(INK);body.addView(web,new LinearLayout.LayoutParams(-1,-1));web.getSettings().setUserAgentString(web.getSettings().getUserAgentString()+" PortfolioStudioMobile/3.4 StudioTheme/"+(light?"light":"dark")+(android.animation.ValueAnimator.areAnimatorsEnabled()?"":" StudioReducedMotion"));web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);
 web.setWebViewClient(new WebViewClient(){
  public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
   Uri uri=request.getUrl();
   if(!origin().equals(uri.getScheme()+"://"+uri.getEncodedAuthority())||!"GET".equals(request.getMethod()))return null;
   String path=uri.getPath();
   if(path==null||path.contains("..")||path.startsWith("/api/"))return null;
   if(path.equals("/"))path="/index.html";
   if(path.startsWith("/vendor/scan/")&&path.endsWith(".traineddata.gz"))path=path.substring(0,path.length()-2)+"bin";
   String type=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":path.endsWith(".wasm")?"application/wasm":path.endsWith(".json")?"application/json":path.endsWith(".woff2")?"font/woff2":"application/octet-stream";
   try{return new WebResourceResponse(type,type.startsWith("text/")?"UTF-8":null,getAssets().open("desk"+path));}catch(IOException ignored){return null;}
  }
  public void onPageFinished(WebView view,String url){if(view==web){
   boolean visitor=paired()&&url.startsWith(origin()+"/?preview=1");
   root.getChildAt(0).setVisibility(visitor?View.GONE:View.VISIBLE);
   nav.setVisibility(visitor?View.GONE:View.VISIBLE);
   files.attach(view);pageTheme();
  }}
  public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){if(req.isForMainFrame()&&view==web)notifyUser("Website unavailable. Check your network and try again.");}
  @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){Uri u=req.getUrl();if(!req.isForMainFrame())return false;if("http".equals(u.getScheme())){startActivity(new Intent(Intent.ACTION_VIEW,u));return true;}if(!"https".equals(u.getScheme()))return true;
 if(u.getPath().equals("/mobile/open")&&origin().equals("https://"+u.getEncodedAuthority())){receiveScreen(new Intent(Intent.ACTION_VIEW,u));return true;}if(!origin().equals("https://"+u.getEncodedAuthority())||u.getPath().equals("/api/portfolio")&&("login".equals(u.getQueryParameter("action"))||"folders".equals(u.getQueryParameter("action")))){startActivity(new Intent(Intent.ACTION_VIEW,u));return true;}return false;}});
 web.setWebChromeClient(new WebChromeClient(){
 public void onPermissionRequest(PermissionRequest request){
  if(!paired()||!request.getOrigin().toString().replaceFirst("/$","").equals(origin())){request.deny();return;}
  ArrayList<String> permissions=new ArrayList<>();for(String resource:request.getResources()){
   if(resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE))permissions.add(android.Manifest.permission.CAMERA);
   else if(resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE))permissions.add(android.Manifest.permission.RECORD_AUDIO);
   else{request.deny();return;}}
  if(mediaRequest!=null)mediaRequest.deny();mediaRequest=request;requestPermissions(permissions.toArray(new String[0]),22);
 }
 public void onPermissionRequestCanceled(PermissionRequest req){if(mediaRequest==req)mediaRequest=null;}
 public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=cb;try{Intent picker=params.createIntent();picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);startActivityForResult(picker,21);return true;}catch(Exception e){fileCallback=null;return false;}}});
 final String address=origin()+(advancedRoute.equals("preview")?"/?preview=1#home":"/#"+advancedRoute);final WebView target=web;
 if(!paired()){target.loadUrl(address);return;}
 openSession(target,address);
 }
 void openSession(WebView target,String address){
 webRenewAt=0;
 pool.execute(()->{try{HttpURLConnection c=connection(origin()+"/api/portfolio?action=mobile","GET",true);String cookie;try{if(c.getResponseCode()!=302)throw new IOException("Phone session expired. Reconnect under Devices & sync.");cookie=c.getHeaderField("Set-Cookie");if(cookie==null||!cookie.startsWith("admin="))throw new IOException("Website session unavailable.");}finally{c.disconnect();}
 runOnUiThread(()->{if(web==target&&paired())android.webkit.CookieManager.getInstance().setCookie(origin(),cookie,ok->{if(web!=target)return;
 if(!ok){notifyUser("Could not refresh the website session.");if(address==null)webRenewAt=1;else go("Connect");return;}
 webRenewAt=renewAt;
 if(address!=null)target.loadUrl(address);
 else target.evaluateJavascript("window.dispatchEvent(new Event('studio-resumed'))",null);});});
 }catch(Exception ex){runOnUiThread(()->{if(web==target){notifyUser(ex.getMessage());if(address!=null||!paired())go("Connect");else webRenewAt=1;}});}});
 }
 public void onRequestPermissionsResult(int code,String[] permissions,int[] results){super.onRequestPermissionsResult(code,permissions,results);if(code!=22||mediaRequest==null)return;boolean ok=results.length>0;for(int r:results)ok&=r==android.content.pm.PackageManager.PERMISSION_GRANTED;if(ok)mediaRequest.grant(mediaRequest.getResources());else mediaRequest.deny();mediaRequest=null;}
 public void onBackPressed(){if(screen.equals("Advanced")&&web!=null&&web.canGoBack()){web.goBack();return;}if(screen.equals("Advanced")){go(advancedParent);return;}if(screen.equals("Detail"))go("Projects");else if(!screen.equals("Home"))go("Home");else super.onBackPressed();}
}
