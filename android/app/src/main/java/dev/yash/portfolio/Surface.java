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
  BACK=light?0xfff4f5f3:0xff101e27;CARD=light?0xffffffff:0xff172a34;
  EDGE=light?0xffd7dfde:0xff344954;MINT=light?0xff186760:0xff8ad0bd;
  LIGHT=light?0xff15262e:0xfff4f2e9;MUTED=light?0xff50636b:0xffb0c1c8;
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
}
