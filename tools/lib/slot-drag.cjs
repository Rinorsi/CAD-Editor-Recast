const assert = require('node:assert/strict');

module.exports = function slotDrag(context, doc) {
  const listeners = {mousemove:[], mouseup:[]};
  const add = doc.addEventListener.bind(doc), remove = doc.removeEventListener?.bind(doc);
  doc.addEventListener = (type, fn) => listeners[type] ? listeners[type].push(fn) : add(type, fn);
  doc.removeEventListener = (type, fn) => {
    if (listeners[type]) listeners[type] = listeners[type].filter(other => other !== fn);
    else if (remove) remove(type, fn);
  };
  const send = (type, event) => listeners[type].slice().forEach(fn => fn(event));
  return function drag(source, target, distance=6) {
    context.WE_DND.cells.forEach(({el},index) => {
      const left=index%10*40, top=Math.floor(index/10)*40;
      el.getBoundingClientRect=()=>({left,top,width:30,height:30,right:left+30,bottom:top+30});
    });
    const point = el => {const rect=el.getBoundingClientRect();return {button:0,clientX:rect.left+10,clientY:rect.top+10};};
    const start=point(source), end=point(target);
    source.fire('mousedown',start);
    send('mousemove',{...start,clientX:start.clientX+distance});
    const dragging=!!context.WE_DND.ghost;
    send('mouseup',end);
    assert.equal(listeners.mousemove.length,0);assert.equal(listeners.mouseup.length,0);
    if (dragging) source.fire('click',end);
    assert.ok(!context.WE_DND.ghost);
    return dragging;
  };
};
