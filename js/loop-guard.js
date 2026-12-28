(function(){
/* ไม่มีตัวกันลูปเครื่องมือแล้ว (ตามคำสั่งเจ้าของ): ไม่ครอบ dispatchTool ไม่หยุด ไม่ส่งคำใบ้ ไม่จำกัดจำนวนครั้ง
   คงไว้เฉพาะการรีเซ็ตตัวนับของ orchestrator ตอนเริ่มงานรอบใหม่ */
function reset(){if(typeof orchestratorState!=='undefined')Object.assign(orchestratorState,{gateRetries:0,noopCount:0,validationRetries:0,softBlocks:0,hardBlockCount:0,planOnlyCount:0});}
['orchestratorRun','resumeOrchestrator'].forEach(function(k){var o=window[k];if(typeof o==='function')window[k]=function(){reset();return o.apply(this,arguments);};});
window.ninoLoopGuard={reset:reset};
})();
