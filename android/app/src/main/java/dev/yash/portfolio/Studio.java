package dev.yash.portfolio;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.graphics.*;

import android.view.*;
import android.widget.*;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;




public final class Studio extends Activity {
 int INK,PANEL,CYAN,TEXT;
 Typeface heading,sans,mono;
 boolean light;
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
 }
 void iconButton(LinearLayout parent,String kind,String description,View.OnClickListener tap){
  FrameLayout hit=new FrameLayout(this);hit.setFocusable(true);hit.setContentDescription(description);
  hit.addView(new Surface.Icon(this,kind,TEXT),new FrameLayout.LayoutParams(dp(23),dp(23),Gravity.CENTER));
  hit.setOnClickListener(tap);Surface.press(hit);parent.addView(hit,new LinearLayout.LayoutParams(dp(46),dp(48)));
 }
 void sectionMenu(View anchor){
  PopupMenu menu=new PopupMenu(new android.view.ContextThemeWrapper(this,light?android.R.style.Theme_Material_Light:android.R.style.Theme_Material),anchor);
  String[][] entries={
   {"Habits","tools/today"},{"Calendar","tools/calendar"},{"Habit grid","tools/grid"},{"Weekly review","tools/insights"},
   {"Workspace","workspace"},{"Profile & sharing","workspace/profile"},{"Projects","workspace/projects"},{"Notes","workspace/notes"},{"Study Material","workspace/material"},{"Software","workspace/software"},{"Articles","workspace/articles"},
   {"Project journal","workspace/journal"},{"Writing notebook","workspace/writing"},{"Files & gallery","workspace/files"},{"Goals & reminders","workspace/goals"},{"Announcements","workspace/announcements"},{"Setup & export","workspace/settings"},
   {"Overview","home"},{"Public projects","projects"},{"Published notes","notes"},{"Published articles","articles"},{"Updates","updates"},{"Gallery","gallery"}
  };
  for(String[] row:entries)menu.getMenu().add(row[0]).setOnMenuItemClickListener(item->{
   openAdvanced(row[1]);return true;
  });
  String session=android.webkit.CookieManager.getInstance().getCookie(origin()+"/");
  if(!paired()&&session!=null&&session.contains("admin=admin."))menu.getMenu().add("Members and payment emails").setOnMenuItemClickListener(i->{openAdvanced("workspace/register");return true;});
  menu.getMenu().add("Sign out").setOnMenuItemClickListener(i->{signOut();return true;});
  menu.show();
 }
 LinearLayout body,nav; ScrollView scroll; SharedPreferences prefs;
 WebFiles files;
 ExecutorService pool=Executors.newSingleThreadExecutor(); Handler handler=new Handler(Looper.getMainLooper());
 final Runnable tick=new Runnable(){public void run(){if(web!=null&&paired()&&webRenewAt>0&&SystemClock.elapsedRealtime()>=webRenewAt)openSession(web,null);handler.postDelayed(this,30000);}};
 static byte[] bytes(InputStream in)throws IOException{try(InputStream src=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){copy(src,out);return out.toByteArray();}}
 static void copy(InputStream src,OutputStream out)throws IOException{byte[] b=new byte[65536];int n;while((n=src.read(b))!=-1)out.write(b,0,n);}
 static JSONObject obj(String s){try{return new JSONObject(s);}catch(Exception e){return new JSONObject();}}

 AppLogin login;
 TextView feedback;
 boolean signedIn;
 String requested="";
 LinearLayout root;
 final String[] tabs={"Habits","Projects","Notes","Library","More"};
 String advancedRoute="tools/today";
 WebView web;
 PermissionRequest mediaRequest;
 ValueCallback<Uri[]> fileCallback;
 public void onCreate(Bundle b){super.onCreate(b);
 heading=Typeface.createFromAsset(getAssets(),"desk/quest-assets/playfair-display.ttf");
 sans=Typeface.createFromAsset(getAssets(),"dm-sans.ttf");
 mono=Typeface.createFromAsset(getAssets(),"space-mono.ttf");
 prefs=getSharedPreferences("studio",MODE_PRIVATE);
 prefs.edit().remove(DeviceVault.SLOT).apply();
 if(prefs.contains("key")){prefs.edit().remove("key").apply();android.webkit.CookieManager.getInstance().removeAllCookies(null);}
 light=prefs.getBoolean("light",(getResources().getConfiguration().uiMode&android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_NO);
 palette();

 try{files=new WebFiles(this,origin());}catch(Exception e){throw new IllegalStateException(e);}
 login=new AppLogin(this);
 loginPage();
 if(!login.accept(getIntent().getData())){
  login.clear();receiveScreen(getIntent());
 }
 }
 private void receiveScreen(Intent intent){
  Uri uri=intent.getData();
  if(uri==null||!origin().equals(uri.getScheme()+"://"+uri.getEncodedAuthority())||!"/mobile/open".equals(uri.getPath()))return;
  String view=uri.getQueryParameter("view");
  if(view==null||!view.matches("(home|projects|project/[a-z0-9-]+|gallery|notes|articles|updates|workspace(/[a-z-]+)?|tools/[a-z-]+)"))return;
  if(signedIn)openAdvanced(view);else requested=view;
 }
 protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);
  if(!login.accept(intent.getData()))receiveScreen(intent);
 }
 protected void onResume(){super.onResume();handler.post(tick);}
 protected void onPause(){handler.removeCallbacks(tick);super.onPause();}
 protected void onDestroy(){handler.removeCallbacks(tick);disposePage();pool.shutdown();super.onDestroy();}
 void disposePage(){
  files.closeChannel();
  if(mediaRequest!=null){mediaRequest.deny();mediaRequest=null;}
  if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}
  if(web!=null){
   WebView old=web;web=null;
   old.stopLoading();
   if(old.getParent() instanceof ViewGroup)((ViewGroup)old.getParent()).removeView(old);
   old.destroy();
  }
 }
 int dp(float x){return (int)(getResources().getDisplayMetrics().density*x+.5f);}
 void notifyUser(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 volatile long renewAt=0,webRenewAt=0;
 boolean linking;
 String accessToken="";

 String deviceKey="";
 boolean paired(){return !deviceKey.isEmpty();}
 void unlink(){deviceKey="";accessToken="";renewAt=0;webRenewAt=0;}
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
   if(action.equals("device-exchange"))deviceKey=data.getString("deviceKey");
   accessToken=data.getString("token");
   renewAt=SystemClock.elapsedRealtime()+600000L;
   return data;
  }finally{c.disconnect();}
 }
 String access()throws Exception{
  if(SystemClock.elapsedRealtime()>=renewAt)authorizeDevice("device-refresh",deviceKey);
  return accessToken;
 }
 String origin(){return "https://yashjoshiportfolio-zeta.vercel.app";}
 HttpURLConnection connection(String url,String method,boolean owner)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setRequestMethod(method);c.setConnectTimeout(12000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(false);if(owner&&paired()&&url.startsWith(origin()+"/"))c.setRequestProperty("Authorization","Bearer "+access());return c;}
 android.graphics.drawable.Drawable panel(int fill,int stroke,int radius){return Surface.panel(fill,stroke,radius,getResources().getDisplayMetrics().density);}
 TextView type(String value,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(value);t.setTextColor(color);t.setTextSize(size);t.setTypeface(Typeface.create(sans,bold?Typeface.BOLD:Typeface.NORMAL));t.setIncludeFontPadding(false);return t;}
 TextView text(String value,int size,int color){TextView t=type(value,size,color,false);t.setLineSpacing(dp(2),1);t.setPadding(0,dp(5),0,dp(5));body.addView(t);return t;}
 void title(String value){TextView h=text(value,29,TEXT);h.setTypeface(heading);h.setPadding(0,dp(6),0,dp(12));}
 void label(String value){TextView t=text(value,12,CYAN);t.setLetterSpacing(.08f);t.setTypeface(mono);t.setPadding(0,dp(14),0,dp(5));}
 Button button(LinearLayout parent,String s,Runnable action){Button b=new Button(this);b.setTypeface(sans);b.setText(s);b.setAllCaps(false);b.setTextSize(15);b.setTextColor(TEXT);b.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);b.setPadding(dp(15),dp(9),dp(15),dp(9));b.setMinHeight(dp(46));b.setMinimumHeight(dp(46));Surface.press(b);b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x448ad0bd),panel(tone(0xff232636,0xffffffff),Surface.EDGE,9),null));b.setOnClickListener(v->action.run());LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(parent.getOrientation()==1?-1:-2,-2);lp.topMargin=dp(4);lp.bottomMargin=dp(4);parent.addView(b,lp);return b;}
 int gutter(){return dp(Math.max(16,Math.round(getResources().getConfiguration().screenWidthDp*.042f)));}

 void message(String value){
  if(feedback!=null){feedback.setText(value);feedback.setVisibility(value.isEmpty()?View.GONE:View.VISIBLE);}
  else if(!value.isEmpty())notifyUser(value);
 }
 void shell(){
  root=new LinearLayout(this);root.setOrientation(1);root.setBackgroundColor(INK);setContentView(root);
  body=new LinearLayout(this);body.setOrientation(1);
 }
 EditText input(String hint,boolean secret){
  EditText field=new EditText(this);
  field.setTextColor(TEXT);field.setHintTextColor(Surface.MUTED);
  field.setSingleLine(true);field.setTextSize(16);field.setHint(hint);field.setContentDescription(hint);
  field.setInputType(android.text.InputType.TYPE_CLASS_TEXT|(secret?android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD:android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS));
  field.setTypeface(sans);field.setAutofillHints(secret?View.AUTOFILL_HINT_PASSWORD:View.AUTOFILL_HINT_USERNAME);
  field.setSaveEnabled(false);field.setPadding(dp(15),0,dp(15),0);field.setBackground(panel(PANEL,Surface.EDGE,12));
  LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,dp(54));params.bottomMargin=dp(12);field.setLayoutParams(params);
  return field;
 }
 void loginPage(){
  signedIn=false;
  shell();
  scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setVerticalScrollBarEnabled(false);
  root.addView(scroll,new LinearLayout.LayoutParams(-1,-1));
  scroll.addView(body,new ScrollView.LayoutParams(-1,-2));
  int edge=Math.max(dp(24),(getResources().getDisplayMetrics().widthPixels-dp(416))/2);
  body.setPadding(edge,dp(32),edge,dp(24));body.setGravity(Gravity.CENTER_VERTICAL);
  ImageView logo=new ImageView(this);logo.setImageResource(getApplicationInfo().icon);
  logo.setBackground(panel(INK,Surface.EDGE,17));logo.setClipToOutline(true);
  body.addView(logo,new LinearLayout.LayoutParams(dp(70),dp(70)));
  label("PRODUCTIVITY   /   SIGN IN");title("Personal Workspace");
  EditText id=input("Login ID",false),password=input("Password",true);
  password.setSaveEnabled(false);body.addView(id);body.addView(password);
  Button submit=button(body,"Sign in",()->{login.password(id.getText().toString(),password.getText().toString());password.getText().clear();});
  submit.setTextColor(INK);submit.setBackground(panel(CYAN,0,12));submit.setGravity(Gravity.CENTER);
  password.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
  password.setOnEditorActionListener((v,a,e)->{if(a!=android.view.inputmethod.EditorInfo.IME_ACTION_DONE)return false;submit.performClick();return true;});
  Button recover=button(body,"Recover ID or password with Google",()->login.start("recover"));
  recover.setBackgroundColor(INK);recover.setTextColor(CYAN);recover.setGravity(Gravity.CENTER);
  label("FIRST VISIT OR OWNER");
  text("Verify your email in the browser, then return here. New accounts need owner approval.",14,Surface.MUTED);
  button(body,"Continue with Google  ↗",()->login.start("login")).setGravity(Gravity.CENTER);
  Button pair=button(body,"Use an owner pairing code",this::pairCode);
  pair.setGravity(Gravity.CENTER);pair.setBackgroundColor(INK);pair.setTextColor(Surface.MUTED);
  TextView policy=text("Privacy policy   ·   Terms of use",13,CYAN);
  policy.setGravity(Gravity.CENTER);policy.setPadding(0,dp(12),0,dp(12));
  policy.setOnClickListener(v->new AlertDialog.Builder(this).setItems(new String[]{"Privacy policy","Terms of use"},(d,i)->{
   WebView doc=new WebView(this);protect(doc);
   doc.loadUrl(origin()+(i==0?"/privacy.html":"/terms.html"));
   Dialog info=new Dialog(this);info.setContentView(doc);info.setOnDismissListener(x->doc.destroy());info.show();
   info.getWindow().setLayout(-1,-1);
  }).show());
  feedback=text("",14,CYAN);feedback.setVisibility(View.GONE);
 }
 void pairCode(){
  EditText key=input("One-time code",true);
  key.setSaveEnabled(false);key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
  new AlertDialog.Builder(this).setTitle("Owner access").setMessage("Get a fresh code from Setup & export on your signed-in device. This session lasts until you sign out or close the app.")
   .setView(key).setNegativeButton("Cancel",null).setPositiveButton("Sign in",(d,i)->{
    String code=key.getText().toString().trim();
    if(code.isEmpty()){message("Enter a pairing code.");return;}
    if(linking||login.busy())return;
    login.clear();linking=true;
    message("Checking code…");
    pool.execute(()->{try{
     authorizeDevice("device-exchange",code);
     runOnUiThread(()->{linking=false;if(!signedIn&&!isDestroyed())enter("tools/today");});
    }catch(Exception e){runOnUiThread(()->{linking=false;message("Invalid or expired code. Get a new code.");});}});
   }).show();
 }
 void signOut(){
  if(web==null)return;
  new AlertDialog.Builder(this).setTitle("Sign out of this workspace?").setNegativeButton("Stay",null)
   .setPositiveButton("Sign out",(d,i)->{if(web!=null)web.evaluateJavascript("if(window.workspaceExit)window.workspaceExit();else location.assign('/mobile/sign-out')",null);}).show();
 }
 void lock(){
  disposePage();unlink();login.clear();requested="";loginPage();
 }
 void enter(String route){
  if(isDestroyed()||isFinishing())return;
  disposePage();
  feedback=null;signedIn=true;
  advancedRoute=route.equals("tools/today")&&!requested.isEmpty()?requested:route;requested="";
  shell();header();
  root.addView(body,new LinearLayout.LayoutParams(-1,0,1));
  navigation();advanced();
 }
 String section(){
  if(advancedRoute.startsWith("tools/"))return "Habits";
  if(advancedRoute.startsWith("workspace/projects")||advancedRoute.startsWith("workspace/journal"))return "Projects";
  if(advancedRoute.startsWith("workspace/notes")||advancedRoute.startsWith("workspace/writing"))return "Notes";
  if(advancedRoute.startsWith("workspace/material")||advancedRoute.startsWith("workspace/articles")||advancedRoute.startsWith("workspace/software"))return "Library";
  return "More";
 }
 void switchTab(String item){
  if(item.equals("More")){sectionMenu(nav);return;}
  openAdvanced(item.equals("Habits")?"tools/today":item.equals("Projects")?"workspace/projects":item.equals("Notes")?"workspace/notes":"workspace/material");
 }
 void openAdvanced(String route){
  if(web==null||!signedIn)return;
  if(web.getUrl()!=null&&web.getUrl().startsWith(origin()+"/#"))
   web.evaluateJavascript("location.hash="+JSONObject.quote("#"+route),null);
  else web.loadUrl(origin()+"/#"+route);
  select(route);
 }
 void select(String route){
  String old=section();advancedRoute=route;
  if(!section().equals(old)){root.removeView(nav);navigation();}
 }
 void header(){
  LinearLayout bar=new LinearLayout(this);bar.setPadding(gutter(),dp(5),gutter()-dp(10),dp(5));bar.setGravity(Gravity.CENTER_VERTICAL);root.addView(bar,0);
  String displayName="Workspace";
  ImageView badge=new ImageView(this);
  badge.setImageResource(getApplicationInfo().icon);
  badge.setBackground(panel(INK,Surface.EDGE,9));
  badge.setClipToOutline(true);
  badge.setOnClickListener(v->openAdvanced("workspace/profile"));
  badge.setContentDescription("Profile");bar.addView(badge,new LinearLayout.LayoutParams(dp(40),dp(40)));
  TextView brand=type(displayName,17,TEXT,true);brand.setOnClickListener(v->openAdvanced("workspace/profile"));brand.setSingleLine();brand.setEllipsize(android.text.TextUtils.TruncateAt.END);brand.setPadding(dp(10),0,0,0);bar.addView(brand,new LinearLayout.LayoutParams(0,-2,1));
  iconButton(bar,"Library","Account settings",v->openAdvanced("workspace/settings"));
  iconButton(bar,light?"Moon":"Sun",light?"Switch to dark mode":"Switch to light mode",v->toggleTheme());
  iconButton(bar,"Menu","All sections",this::sectionMenu);
 }
 void navigation(){
  nav=new LinearLayout(this);nav.setPadding(dp(2),dp(5),dp(2),dp(4));nav.setBackgroundColor(tone(0xff172a34,0xffffffff));root.addView(nav);
  for(String s:tabs){boolean active=s.equals(section())||s.equals("Habits")&&section().equals("Home");int color=active?CYAN:Surface.MUTED;LinearLayout tab=new LinearLayout(this);tab.setOrientation(1);tab.setGravity(Gravity.CENTER);if(active)tab.setBackground(panel(tone(0xff203e40,0xffe3f0ec),0,13));Surface.press(tab);tab.setOnClickListener(v->switchTab(s));tab.setSelected(active);tab.setFocusable(true);tab.setContentDescription(s);tab.addView(new Surface.Icon(this,s,color),new LinearLayout.LayoutParams(dp(24),dp(24)));TextView name=type(s,11,color,active);name.setGravity(Gravity.CENTER);name.setSingleLine();name.setAutoSizeTextTypeUniformWithConfiguration(9,12,1,android.util.TypedValue.COMPLEX_UNIT_SP);tab.addView(name,new LinearLayout.LayoutParams(-1,dp(20)));nav.addView(tab,new LinearLayout.LayoutParams(0,dp(56),1));
   if(active&&android.animation.ValueAnimator.areAnimatorsEnabled()){tab.setAlpha(.58f);tab.setTranslationY(dp(4));tab.animate().alpha(1).translationY(0).setDuration(240).start();}}
 }
 protected void onActivityResult(int code,int result,Intent data){super.onActivityResult(code,result,data);if(code==31){files.deliver(result==RESULT_OK&&data!=null?data.getData():null);return;}if(code==21){if(fileCallback!=null){
  if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){ClipData clip=data.getClipData();Uri[] items=new Uri[clip.getItemCount()];for(int i=0;i<items.length;i++)items[i]=clip.getItemAt(i).getUri();fileCallback.onReceiveValue(items);}
  else fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}fileCallback=null;return;}}
 private void protect(WebView page){
  WebSettings settings=page.getSettings();
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  settings.setJavaScriptCanOpenWindowsAutomatically(false);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  settings.setSafeBrowsingEnabled(true);
  android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(page,false);
 }
 private Map<String,String> appHeaders(){
  try(Scanner input=new Scanner(getAssets().open("desk/security.json"),"UTF-8")){
   JSONObject values=new JSONObject(input.useDelimiter("\\A").next());
   Map<String,String> headers=new HashMap<>();
   for(Iterator<String> it=values.keys();it.hasNext();){
    String key=it.next();headers.put(key,values.getString(key));
   }
   if(headers.containsKey("Content-Security-Policy"))return headers;
  }catch(Exception ignored){}
  return Collections.singletonMap("Content-Security-Policy","default-src 'none'");
 }
 void advanced(){web=new WebView(this);web.setBackgroundColor(INK);body.addView(web,new LinearLayout.LayoutParams(-1,-1));web.getSettings().setUserAgentString(web.getSettings().getUserAgentString()+" PortfolioStudioMobile/4.3 StudioTheme/"+(light?"light":"dark")+(android.animation.ValueAnimator.areAnimatorsEnabled()?"":" StudioReducedMotion"));web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);protect(web);
 final Map<String,String> headers=appHeaders();
 web.setWebViewClient(new WebViewClient(){
  public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
   Uri uri=request.getUrl();
   if(!origin().equals(uri.getScheme()+"://"+uri.getEncodedAuthority())||!"GET".equals(request.getMethod()))return null;
   String path=uri.getPath();
   if(path==null||path.contains("..")||path.startsWith("/api/"))return null;
   if(path.equals("/"))path="/index.html";
   if(path.startsWith("/vendor/scan/")&&path.endsWith(".traineddata.gz"))path=path.substring(0,path.length()-2)+"bin";
   String type=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":path.endsWith(".wasm")?"application/wasm":path.endsWith(".json")?"application/json":path.endsWith(".woff2")?"font/woff2":path.endsWith(".ttf")?"font/ttf":path.endsWith(".png")?"image/png":"application/octet-stream";
   try{
    WebResourceResponse response=new WebResourceResponse(type,type.startsWith("text/")?"UTF-8":null,getAssets().open("desk"+path));
    if(type.equals("text/html"))response.setResponseHeaders(new HashMap<>(headers));
    return response;
   }catch(IOException ignored){return null;}
  }
  public void onPageFinished(WebView view,String url){if(view==web){
   boolean visitor=url.startsWith(origin()+"/?preview=1");
   root.getChildAt(0).setVisibility(visitor?View.GONE:View.VISIBLE);
   nav.setVisibility(visitor?View.GONE:View.VISIBLE);
   files.attach(view);pageTheme();
  }}
  public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){if(req.isForMainFrame()&&view==web)notifyUser("Website unavailable. Check your network and try again.");}

  public void doUpdateVisitedHistory(WebView v,String url,boolean reload){
   if(v==web&&url.startsWith(origin()+"/#"))select(url.substring(origin().length()+2));
  }
  @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
   if(!req.isForMainFrame())return false;
   Uri u=req.getUrl();
   if(!"https".equals(u.getScheme()))return true;
   if(!origin().equals(u.getScheme()+"://"+u.getEncodedAuthority())){
    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException e){notifyUser("No browser available.");}
    return true;
   }
   if("/mobile/sign-out".equals(u.getPath())){v.post(()->{if(web==v)lock();});return true;}
   if("/mobile/open".equals(u.getPath())){receiveScreen(new Intent(Intent.ACTION_VIEW,u));return true;}
   String action=u.getQueryParameter("action");
   if("/api/portfolio".equals(u.getPath())&&Arrays.asList("login","recover","folders","member-drive","gmail-connect").contains(action)){
    login.start(action);return true;
   }
   return false;
  }
 });
 web.setWebChromeClient(new WebChromeClient(){
 public void onPermissionRequest(PermissionRequest request){
  if(!signedIn||web==null||web.getUrl()==null||!web.getUrl().startsWith(origin()+"/#")||!request.getOrigin().toString().replaceFirst("/$","").equals(origin())){request.deny();return;}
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
 if(!ok){notifyUser("Could not refresh the website session.");if(address==null)webRenewAt=1;else lock();return;}
 webRenewAt=renewAt;
 if(address!=null)target.loadUrl(address);
 else target.evaluateJavascript("window.dispatchEvent(new Event('studio-resumed'))",null);});});
 }catch(Exception ex){runOnUiThread(()->{if(web==target){notifyUser(ex.getMessage());if(address!=null||!paired())lock();else webRenewAt=1;}});}});
 }
 public void onRequestPermissionsResult(int code,String[] permissions,int[] results){super.onRequestPermissionsResult(code,permissions,results);if(code!=22||mediaRequest==null)return;boolean ok=results.length>0;for(int r:results)ok&=r==android.content.pm.PackageManager.PERMISSION_GRANTED;if(ok)mediaRequest.grant(mediaRequest.getResources());else mediaRequest.deny();mediaRequest=null;}

 public void onBackPressed(){
  if(web!=null&&web.canGoBack()){web.goBack();return;}
  if(web!=null&&!advancedRoute.equals("tools/today")){openAdvanced("tools/today");return;}
  if(web!=null)signOut();else super.onBackPressed();
 }
}
