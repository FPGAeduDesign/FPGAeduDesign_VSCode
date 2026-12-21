'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Mirrors VS Code's viewsContainers identifier contract. View IDs may contain dots.
// https://github.com/microsoft/vscode/blob/main/src/vs/workbench/api/browser/viewsExtensionPoint.ts
function validateManifest(manifest) {
    const contributions = manifest.contributes || {};
    const containers = new Set(['explorer', 'debug', 'scm', 'test', 'remote']);
    const ownContainers = new Set();
    for (const descriptors of Object.values(contributions.viewsContainers || {})) {
        if (!Array.isArray(descriptors)) throw new Error('viewsContainers must contain arrays.');
        for (const descriptor of descriptors) {
            if (typeof descriptor.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(descriptor.id)) {
                throw new Error(`Invalid view container ID: ${descriptor.id}. VS Code allows letters, digits, _ and - only.`);
            }
            if (ownContainers.has(descriptor.id)) throw new Error(`Duplicate view container: ${descriptor.id}`);
            if (typeof descriptor.title !== 'string' || !descriptor.title.trim() || typeof descriptor.icon !== 'string' || !descriptor.icon.trim()) throw new Error(`Missing title or icon for ${descriptor.id}`);
            ownContainers.add(descriptor.id); containers.add(descriptor.id);
        }
    }
    const viewIds = new Set();
    for (const [container, views] of Object.entries(contributions.views || {})) {
        if (!containers.has(container)) throw new Error(`Views refer to an undeclared container: ${container}`);
        if (!Array.isArray(views)) throw new Error(`Views for ${container} must be an array.`);
        for (const view of views) {
            if (typeof view.id !== 'string' || !view.id.trim() || typeof view.name !== 'string' || !view.name.trim()) throw new Error(`Invalid view in ${container}`);
            if (viewIds.has(view.id)) throw new Error(`Duplicate view: ${view.id}`);
            viewIds.add(view.id);
        }
    }
    for (const event of manifest.activationEvents || []) {
        if (event.startsWith('onView:') && !viewIds.has(event.slice(7))) throw new Error(`Activation references an undeclared view: ${event}`);
    }
    return viewIds;
}

if (require.main === module) {
    const file = process.argv[2] || path.join(__dirname, '..', 'package.json');
    const manifest = JSON.parse(fs.readFileSync(file === '-' ? 0 : file, 'utf8'));
    const views = validateManifest(manifest);
    console.log(`PASS: VS Code view container identifiers and ${views.size} declared views.`);
}
module.exports = { validateManifest };
