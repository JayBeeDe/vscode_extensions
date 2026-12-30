// The diagram page. The modules add their own listeners when they are loaded.
import '../canvas/render';
import '../canvas/shapePicker';
import '../items/modal';
import '../fields/colorPopup';
import '../items/itemMenu';
import '../items/rename';
import '../items/selection';
import '../canvas/drop';
import '../canvas/viewport';
import '../toolbar/exportImage';
import '../canvas/keyboardDelete';
import { loadType } from '../toolbar/diagramType';
import { clearUndo } from '../toolbar/history';
import { vscode } from '../vscodeApi';
import { connectToVsCode } from './bridge';
import { hideLoadingWhenDrawn } from './loading';

loadType('flowchart');
// The history starts at the diagram now visible, not at the empty page before it.
clearUndo();
if (vscode) connectToVsCode();
else hideLoadingWhenDrawn();
