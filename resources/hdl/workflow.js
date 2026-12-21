(() => {
    'use strict';
    class FpgaeduWorkflow {
        constructor() {
            this.$ = id => document.getElementById(id);
        }
        message(m) {
            const $ = this.$;
            if (m.type === 'project') {
                $('projectEmpty').hidden=true;$('projectOverview').hidden=false;
                $('workflowProjectName').textContent = m.project.name;
                $('projectTop').textContent = m.project.top || 'Sin seleccionar';
                $('projectTestbench').textContent = m.project.selectedTestbench ? m.project.selectedTestbench.file+' · '+m.project.selectedTestbench.top : 'Sin seleccionar · admite estímulos interactivos';
                $('projectConstraints').textContent = m.project.constraintsFile || 'Sin archivo';
                $('projectConfigPath').textContent = m.project.path;
                $('projectSourceCount').textContent = '('+(m.project.sources||[]).length+')';
                $('projectCompileOrder').replaceChildren();for(const file of m.project.sources||[]){const row=document.createElement('li');row.textContent=file;$('projectCompileOrder').append(row);}
                $('workflowBoard').textContent = m.project.board;
            }
            if(m.type==='projectReset'){$('projectOverview').hidden=true;$('projectEmpty').hidden=false;}
        }
    }
    globalThis.FpgaeduWorkflow = FpgaeduWorkflow;
})();
