(function(){"use strict";let e=null;self.onmessage=s=>{const{cmd:l,intervalMs:t}=s.data;if(l==="start"){e!==null&&clearInterval(e);const n=t&&t>=1e3?t:8e3;e=setInterval(()=>{self.postMessage({type:"tick",at:Date.now()})},n)}else l==="stop"&&e!==null&&(clearInterval(e),e=null)}})();
//# sourceMappingURL=heartbeatWorker-Cu8ALGka.js.map
