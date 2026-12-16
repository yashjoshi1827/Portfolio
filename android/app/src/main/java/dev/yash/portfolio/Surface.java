package dev.yash.portfolio;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.View;

/** Small native drawings stay sharp across display densities and font scales. */
final class Surface {
 static final int BACK=0xff151624, CARD=0xff232538, EDGE=0xff414359, MINT=0xff94eaff, LIGHT=0xffedf4fa, MUTED=0xffa6b8c9;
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
   switch(name){case "Habits":line(c,3,12,13,4,23,12);line(c,6,11,6,22,11,22,11,16,15,16,15,22,20,22,20,11);break;
   case "Notes":c.drawRoundRect(5,3,21,23,3,3,p);line(c,9,9,17,9);line(c,9,14,17,14);break;
   case "Projects":c.drawRoundRect(7,7,19,19,2,2,p);for(int i=9;i<=17;i+=4){c.drawLine(i,4,i,7,p);c.drawLine(i,19,i,22,p);c.drawLine(4,i,7,i,p);c.drawLine(19,i,22,i,p);}break;
   case "Library":line(c,4,5,4,21,9,21,9,5,4,5);line(c,12,5,12,21);line(c,15,6,19,5,23,20,19,21,15,6);break;
   default:c.drawRoundRect(4,6,22,21,2,2,p);line(c,9,6,9,4,17,4,17,6);line(c,8,12,11,15,17,10);break;}c.restore();}
 }
}
