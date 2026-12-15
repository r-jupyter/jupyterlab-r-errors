import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';

import { ISettingRegistry } from '@jupyterlab/settingregistry';

/**
 * Initialization data for the @r-jupyter/jupyterlab-errors extension.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-errors:plugin',
  description: 'JupyterLab extension to display R errors and their backtraces',
  autoStart: true,
  optional: [ISettingRegistry],
  activate: (
    app: JupyterFrontEnd,
    settingRegistry: ISettingRegistry | null
  ) => {
    console.log(
      'JupyterLab extension @r-jupyter/jupyterlab-errors is activated!'
    );

    if (settingRegistry) {
      settingRegistry
        .load(plugin.id)
        .then(settings => {
          console.log(
            '@r-jupyter/jupyterlab-errors settings loaded:',
            settings.composite
          );
        })
        .catch(reason => {
          console.error(
            'Failed to load settings for @r-jupyter/jupyterlab-errors.',
            reason
          );
        });
    }
  }
};

export default plugin;
