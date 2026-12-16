package dev.yash.portfolio;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.View;

/** Small native drawings stay sharp across display densities and font scales. */
final class Surface {
 static int BACK,CARD,EDGE,MINT,LIGHT,MUTED;
 static boolean day;
 static void theme(boolean light){
  day=light;
  BACK=light?0xfff5f7f5:0xff101118;CARD=light?0xffffffff:0xff1a1b26;
  EDGE=light?0xffd6dfdd:0xff333548;MINT=light?0xff006f58:0xff71ecc2;
  LIGHT=light?0xff18232f:0xfff6f5fc;MUTED=light?0xff526376:0xffb1b1c9;
 }
 static GradientDrawable panel(int fill,int edge,int radius,float density){
  GradientDrawable d=new GradientDrawable();d.setColor(fill);d.setCornerRadius(radius*density);
  if(edge!=0)d.setStroke(Math.max(1,Math.round(density)),edge);return d;
 }
 static final class Icon extends View {
  private final String name;private final int color;private final Paint p=new Paint(1);
  Icon(Context c,String name,int color){super(c);this.name=name;this.color=color;setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
  void line(Canvas c,float... xy){Path path=new Path();path.moveTo(xy[0],xy[1]);for(int i=2;i<xy.length;i+=2)path.lineTo(xy[i],xy[i+1]);c.drawPath(path,p);}
  protected void onDraw(Canvas c){c.save();float s=Math.min(getWidth(),getHeight())/26f;c.translate((getWidth()-26*s)/2,(getHeight()-26*s)/2);c.scale(s,s);
   p.setColor(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.65f);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
   switch(name){
   case "Menu":line(c,4,6,22,6);line(c,4,13,22,13);line(c,4,20,22,20);break;
   case "Sun":c.drawCircle(13,13,5,p);for(int i=0;i<8;i++){line(c,13,2,13,5);c.rotate(45,13,13);}break;
   case "Moon":Path moon=new Path();moon.moveTo(11,3);moon.cubicTo(7,14,16,18,23,15);moon.cubicTo(20,27,3,25,3,13);moon.quadTo(3,6,11,3);c.drawPath(moon,p);break;
   case "Habits":line(c,2,13,7,13,10,4,15,22,18,13,24,13);break;
   case "Notes":c.drawRoundRect(5,3,21,23,3,3,p);line(c,9,9,17,9);line(c,9,14,17,14);break;
   case "Projects":c.drawRoundRect(7,7,19,19,2,2,p);for(int i=9;i<=17;i+=4){c.drawLine(i,4,i,7,p);c.drawLine(i,19,i,22,p);c.drawLine(4,i,7,i,p);c.drawLine(19,i,22,i,p);}break;
   case "Library":line(c,4,5,4,21,9,21,9,5,4,5);line(c,12,5,12,21);line(c,15,6,19,5,23,20,19,21,15,6);break;
   default:c.drawRoundRect(4,6,22,21,2,2,p);line(c,9,6,9,4,17,4,17,6);line(c,8,12,11,15,17,10);break;}c.restore();}
 }
 // Match the web press and reveal timing using the platform animation clock.
 static void press(View view){
  android.animation.StateListAnimator states=new android.animation.StateListAnimator();
  for(boolean down:new boolean[]{true,false}){
   float scale=down?.965f:1f;
   android.animation.ObjectAnimator a=android.animation.ObjectAnimator.ofPropertyValuesHolder(view,
    android.animation.PropertyValuesHolder.ofFloat(View.SCALE_X,scale),
    android.animation.PropertyValuesHolder.ofFloat(View.SCALE_Y,scale));
   a.setDuration(down?85:185);
   states.addState(down?new int[]{android.R.attr.state_pressed}:new int[]{},a);
  }
  view.setStateListAnimator(states);
 }
 static void revealOnScroll(android.widget.ScrollView scroll,android.widget.LinearLayout list,int delta){
  java.util.Set<View> seen=new java.util.HashSet<>();
  Runnable show=()->{
   int top=scroll.getScrollY(),end=top+scroll.getHeight();
   for(int i=0;i<list.getChildCount();i++){
    View item=list.getChildAt(i);
    if(item.getTop()>=end||item.getBottom()<=top||!seen.add(item))continue;
    if(top>0&&android.animation.ValueAnimator.areAnimatorsEnabled()){
     item.setAlpha(.42f);item.setTranslationY(delta);
     item.animate().alpha(1f).translationY(0).setDuration(330)
       .setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
    }
   }
  };
  scroll.post(show);
  scroll.setOnScrollChangeListener((v,x,y,oldX,oldY)->show.run());
 }
 static final class Summary extends View{
  final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
  final int[] checks=new int[7],due=new int[7];
  int done,total,day;
  float phase=1;
  final String date;
  final String[] days={"M","T","W","T","F","S","S"};
  android.animation.ValueAnimator sweep;
  Summary(Context c,org.json.JSONArray habits,java.time.LocalDate today){
   super(c);
   day=today.getDayOfWeek().getValue()-1;
   java.time.LocalDate monday=today.minusDays(day);
   date=today.format(java.time.format.DateTimeFormatter.ofPattern("EEE d MMM",java.util.Locale.ENGLISH)).toUpperCase(java.util.Locale.ENGLISH);
   for(int i=0;i<habits.length();i++){
    org.json.JSONObject h=habits.optJSONObject(i);
    if(h==null||h.optJSONObject("checks")==null)continue;
    boolean daily=h.optString("freq").equals("daily");
    if(!daily&&!h.optString("freq").equals("weekly"))continue;
    String from=h.optString("start"),until=h.optString("archived");
    for(int j=0;j<=day;j++){
     String d=monday.plusDays(j).toString();
     if(d.compareTo(from)<0||!until.isEmpty()&&d.compareTo(until)>=0)continue;
     boolean marked=h.optJSONObject("checks").has(daily?d:monday.toString());
     if(daily){due[j]++;if(marked)checks[j]++;}
     if(j==day&&until.isEmpty()&&h.optString("stopped").isEmpty()){total++;if(marked)done++;}
    }
   }
   String description=date+", "+done+" of "+total+" habits complete. Daily checks since Monday";
   for(int j=0;j<=day;j++)description+=", "+checks[j]+" of "+due[j];
   setContentDescription(description);
  }
  @Override protected void onAttachedToWindow(){
   super.onAttachedToWindow();
   if(!android.animation.ValueAnimator.areAnimatorsEnabled())return;
   sweep=android.animation.ValueAnimator.ofFloat(0,1);
   sweep.setDuration(560);
   sweep.setInterpolator(new android.view.animation.DecelerateInterpolator());
   sweep.addUpdateListener(a->{phase=(Float)a.getAnimatedValue();invalidate();});
   sweep.start();
  }
  @Override protected void onDetachedFromWindow(){if(sweep!=null)sweep.cancel();super.onDetachedFromWindow();}
  void label(Canvas c,String text,float x,float y,int color,float size,Typeface face){
   p.setStyle(Paint.Style.FILL);p.setColor(color);p.setTextSize(size);p.setTypeface(face);c.drawText(text,x,y,p);
  }
  @Override protected void onDraw(Canvas c){
   float scale=Math.min(getWidth()/288f,getHeight()/126f);
   c.save();c.translate((getWidth()-288*scale)/2,(getHeight()-126*scale)/2);c.scale(scale,scale);
   float percent=total>0?100f*done/total:0;
   p.setStrokeWidth(1);p.setStyle(Paint.Style.STROKE);
   c.save();
   for(int i=0;i<60;i++){
    p.setColor(i<percent*phase*.6f?MINT:(Surface.day?0xffacc6df:0xff53566a));
    c.drawLine(54,6,54,i%5==0?11:9,p);c.rotate(6,54,60);
   }
   c.restore();p.setStrokeWidth(6);p.setColor((Surface.day?0xffd8e6f5:0xff37394e));c.drawCircle(54,60,44,p);
   p.setStrokeCap(Paint.Cap.ROUND);
   p.setShader(new LinearGradient(15,98,93,12,(Surface.day?0xff695ada:0xffa788ff),MINT,Shader.TileMode.CLAMP));
   c.drawArc(10,16,98,104,-90,percent*3.6f*phase,false,p);
   p.setShader(null);p.setStrokeCap(Paint.Cap.BUTT);
   p.setTextAlign(Paint.Align.CENTER);label(c,Math.round(percent)+"%",54,68,LIGHT,23,Typeface.DEFAULT_BOLD);
   p.setTextAlign(Paint.Align.LEFT);
   label(c,date,126,15,MINT,10,Typeface.MONOSPACE);
   label(c,done+" of "+total+" complete",126,38,LIGHT,16,Typeface.DEFAULT_BOLD);
   p.setTextAlign(Paint.Align.CENTER);
   for(int j=0;j<7;j++){
    float x=136+23*j,ratio=due[j]==0?0:checks[j]/(float)due[j];
    p.setColor((Surface.day?0xffdfebf8:0xff36384b));c.drawRoundRect(x-7,51,x+7,96,3,3,p);
    p.setColor(j==day?MINT:(Surface.day?0xff675cc7:0xffbca2ff));c.drawRoundRect(x-7,96-45*ratio*phase,x+7,96,3,3,p);
    label(c,days[j],x,113,j==day?MINT:MUTED,10,Typeface.MONOSPACE);
   }
   c.restore();
  }
 }
}
