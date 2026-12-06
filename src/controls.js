// Keyboard/gamepad actions always use ship-relative flight. A mouse move is not
// required to activate steering. Existing directional action names keep saved bindings valid.
export function flightControls(values,source='keyboard'){
 const read=id=>Math.max(0,Math.min(1,values[id]||0));
 if(source==='touch')return {steering:false,turn:0,strafe:0,thrust:0,brake:false,x:read('right')-read('left'),y:read('down')-read('up')};
 return {steering:true,turn:source==='gamepad'?read('right')-read('left'):0,strafe:source==='gamepad'?0:read('right')-read('left'),thrust:read('up')-read('down'),brake:false,x:0,y:0};
}

export const FLIGHT_KEYS={up:['KeyW','ArrowUp'],down:['KeyS','ArrowDown'],left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],boost:['ShiftLeft','ShiftRight']};

// Cursor coordinates and the projected ship share the same logical viewport.
// Camera lag and zoom must not offset the rotation target.
export function cursorHeading(cursorX,cursorY,shipX,shipY,cameraX,cameraY,zoom,width,height){const dx=cursorX-((shipX-cameraX)*zoom+width/2),dy=cursorY-((shipY-cameraY)*zoom+height/2);return Math.hypot(dx,dy)<4?null:Math.atan2(dy,dx);}

// StarHermit draws touch targets in logical UI pixels, independent of the
// physical drawable size reported by frame(). The inner column leaves room
// for the steering stick even on a 320 px logical viewport.
export function flightTouchLayout(logicalWidth){
 const compact=logicalWidth<600;
 return {
  stick:{offset:compact?[60,152]:[100,215],radius:compact?40:66},
  fire:{offset:compact?[58,160]:[90,215],radius:compact?38:42},
  boost:{offset:compact?[152,150]:[190,185],radius:compact?34:30},
  cloak:{offset:compact?[146,256]:[265,215],radius:compact?34:26},
  mine:{offset:compact?[62,256]:[265,145],radius:compact?32:26},
  talk:{offset:compact?[98,340]:[190,275],radius:compact?26:24},
 };
}
