import type { Request, Response, Router } from 'express';
import express from 'express';
import { matchedData } from 'express-validator';
import {
  MoveResult,
  OntimeEntry,
  PasteResult,
  ProjectRundowns,
  ProjectRundownsList,
  RenumberCues,
  Rundown,
  RundownImportPayload,
} from 'ontime-types';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { paramsWithId } from '../../middleware/validation.js';
import { getCurrentRundown, getCurrentRundownId, getProcessedRundown } from './rundown.dao.js';
import {
  addEntry,
  applyDelay,
  batchEditEntries,
  cloneEntry,
  applyImportToRundown,
  createNewRundown,
  createRundownFromImport,
  deleteAllEntries,
  deleteEntries,
  deleteRundown,
  duplicateExistingRundown,
  editEntry,
  groupEntries,
  loadRundown,
  moveEntries,
  pasteEntries,
  renameRundown,
  renumberEntries,
  reorderEntry,
  swapEvents,
  ungroupEntries,
  entryFitGroupDuration,
} from './rundown.service.js';
import { normalisedToRundownArray } from './rundown.utils.js';
import {
  clonePostValidator,
  entryBatchPutValidator,
  entryPostValidator,
  entryPutValidator,
  entryRenumberValidator,
  entryReorderValidator,
  entrySwapValidator,
  rundownArrayOfIds,
  rundownImportValidator,
  rundownPatchValidator,
  rundownPostValidator,
  validatePasteEntries,
} from './rundown.validation.js';

export const router: Router = express.Router();

// #region operations on project rundowns =========================

/**
 * Returns all rundowns in the project
 */
router.get('/', (_req: Request, res: Response<ProjectRundownsList>) => {
  const projectRundowns = getDataProvider().getProjectRundowns();
  res.json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

/**
 * Returns the current rundown
 */
router.get('/current', (req: Request, res: Response<Rundown>) => {
  sendLoadedRundown(req, res);
});

/**
 * Returns a given rundown in its normalised client shape
 */
router.get('/:id', paramsWithId, (req: Request, res: Response<Rundown>) => {
  if (req.params.id === getCurrentRundownId()) {
    sendLoadedRundown(req, res);
    return;
  }
  res.json(getProcessedRundown(req.params.id));
});

/**
 * Shared JSON body and etag of the loaded rundown, which every client fetches after each change
 * Rebuilt when its entries object changes, on every commit and load
 */
let loadedRundownResponse: { entries: Rundown['entries']; body: Buffer; etag: string | undefined } | null = null;

/**
 * Sends the loaded rundown, reusing its shared body and etag
 * Matches res.json because the app sets no json replacer or spaces
 */
function sendLoadedRundown(req: Request, res: Response) {
  const rundown = getCurrentRundown();
  if (loadedRundownResponse?.entries !== rundown.entries) {
    const body = Buffer.from(JSON.stringify(rundown));
    // express skips hashing the body when the etag is already set
    const etag: string | undefined = req.app.get('etag fn')?.(body);
    loadedRundownResponse = { entries: rundown.entries, body, etag };
  }
  if (loadedRundownResponse.etag) res.set('ETag', loadedRundownResponse.etag);
  res.type('json').send(loadedRundownResponse.body);
}

/**
 * Loads a given rundown
 */
router.post('/:id/load', paramsWithId, async (req: Request, res: Response<ProjectRundownsList>) => {
  const projectRundowns = await loadRundown(req.params.id);
  res.status(200).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

/**
 * Creates a new rundown
 */
router.post('/', rundownPostValidator, async (req: Request, res: Response<ProjectRundownsList>) => {
  const projectRundowns = await createNewRundown(req.body.title);
  res.status(201).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

/**
 * Duplicates an existing rundown
 */
router.post('/:id/duplicate', paramsWithId, async (req: Request, res: Response<ProjectRundownsList>) => {
  const projectRundowns = await duplicateExistingRundown(req.params.id);
  res.status(201).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

/**
 * Patches the data of an existing rundown
 * Currently only the title can be changed
 */
router.patch('/:id', rundownPatchValidator, async (req: Request, res: Response<ProjectRundownsList>) => {
  const projectRundowns = await renameRundown(req.params.id, req.body.title);
  res.status(200).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

/**
 * Deletes a rundown if not loaded
 */
router.delete('/:id', paramsWithId, async (req: Request, res: Response<ProjectRundownsList>) => {
  const newProjectRundowns = await deleteRundown(req.params.id);
  res.status(200).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(newProjectRundowns) });
});

/**
 * Applies an imported rundown: override or merge into an existing rundown, or create a new one.
 */
router.post('/import', rundownImportValidator, async (req: Request, res: Response<ProjectRundownsList>) => {
  const { mode, targetRundownId, rundown, customFields, providedFields } = matchedData<RundownImportPayload>(req);
  let projectRundowns: ProjectRundowns;
  if (mode === 'new') {
    projectRundowns = await createRundownFromImport(rundown, customFields);
  } else {
    // the validator guarantees this for override/merge, the guard narrows the type and adds defence in depth
    if (!targetRundownId) {
      throw new InvalidInputError('targetRundownId is required when mode is override or merge');
    }
    projectRundowns = await applyImportToRundown(
      mode,
      targetRundownId,
      rundown,
      customFields,
      providedFields ?? { event: [], custom: [] },
    );
  }
  res.status(200).json({ loaded: getCurrentRundown().id, rundowns: normalisedToRundownArray(projectRundowns) });
});

// #endregion operations on project rundowns ======================

// #region operations on rundown entries ==========================

/**
 * Creates a new entry in a given rundown
 */
router.post('/:rundownId/entry', entryPostValidator, async (req: Request, res: Response<OntimeEntry>) => {
  const newEvent = await addEntry(req.params.rundownId, req.body);
  res.status(201).send(newEvent);
});

/**
 * Edits an entry in a given rundown
 */
router.put('/:rundownId/entry', entryPutValidator, async (req: Request, res: Response<OntimeEntry>) => {
  const event = await editEntry(req.params.rundownId, req.body);
  res.status(200).send(event);
});

/**
 * Edits an entry in a given rundown
 */
router.put('/:rundownId/batch', entryBatchPutValidator, async (req: Request, res: Response<Rundown>) => {
  const rundown = await batchEditEntries(req.params.rundownId, req.body.ids, req.body.data);
  res.status(200).send(rundown);
});

/**
 * Reorders two entries in a rundown
 */
router.patch('/:rundownId/reorder', entryReorderValidator, async (req: Request, res: Response<Rundown>) => {
  const { entryId, destinationId, order } = req.body;
  const rundown = await reorderEntry(req.params.rundownId, entryId, destinationId, order);
  res.status(200).send(rundown);
});

/**
 * Applies a delay into the schedule
 */
router.patch('/:rundownId/applydelay/:id', paramsWithId, async (req: Request, res: Response<Rundown>) => {
  const rundown = await applyDelay(req.params.rundownId, req.params.id);
  res.status(200).send(rundown);
});

/**
 * Swaps data between two Ontime events
 */
router.patch('/:rundownId/swap', entrySwapValidator, async (req: Request, res: Response<Rundown>) => {
  const rundown = await swapEvents(req.params.rundownId, req.body.from, req.body.to);
  res.status(200).send(rundown);
});

/**
 * Clones the contents of an entry into a new one
 */
router.post('/:rundownId/clone/:id', paramsWithId, clonePostValidator, async (req: Request, res: Response<Rundown>) => {
  const rundown = await cloneEntry(req.params.rundownId, req.params.id, {
    before: req.body?.before,
    after: req.body?.after,
  });
  res.status(200).send(rundown);
});

/**
 * Copies entries from a rundown of the project into this one
 */
router.post('/:rundownId/paste', validatePasteEntries, async (req: Request, res: Response<PasteResult>) => {
  const result = await pasteEntries(req.params.rundownId, req.body);
  res.status(200).send(result);
});

/**
 * Moves entries from another rundown of the project into this one
 */
router.post('/:rundownId/move', validatePasteEntries, async (req: Request, res: Response<MoveResult>) => {
  const result = await moveEntries(req.params.rundownId, req.body);
  res.status(200).send(result);
});

/**
 * Creates a group out of a list of entries
 */
router.post('/:rundownId/group', rundownArrayOfIds, async (req: Request, res: Response<Rundown>) => {
  const rundown = await groupEntries(req.params.rundownId, req.body.ids);
  res.status(200).send(rundown);
});

/**
 * Dissolves a group by moving its children to the main rundown
 */
router.post('/:rundownId/ungroup/:id', paramsWithId, async (req: Request, res: Response<Rundown>) => {
  const rundown = await ungroupEntries(req.params.rundownId, req.params.id);
  res.status(200).send(rundown);
});

/**
 * Change a events duration to fit inside the group target
 */
router.post('/:rundownId/:id/fit-group-duration', paramsWithId, async (req: Request, res: Response<Rundown>) => {
  const rundown = await entryFitGroupDuration(req.params.rundownId, req.params.id);
  res.status(200).send(rundown);
});

/**
 * Deletes a list of entries by their ID
 */
router.delete('/:rundownId/entries', rundownArrayOfIds, async (req: Request, res: Response<Rundown>) => {
  const rundown = await deleteEntries(req.params.rundownId, req.body.ids);
  res.status(200).send(rundown);
});

/**
 * Deletes all entries in a given rundown
 */
router.delete('/:rundownId/all', async (req: Request, res: Response<Rundown>) => {
  const rundown = await deleteAllEntries(req.params.rundownId);
  res.status(200).send(rundown);
});

/**
 * Reorders two entries in a rundown
 */
router.patch('/:rundownId/renumber', entryRenumberValidator, async (req: Request, res: Response<Rundown>) => {
  const { ids, prefix, start, increment } = matchedData<RenumberCues>(req);
  const rundown = await renumberEntries(req.params.rundownId, ids, prefix, start, increment);
  res.status(200).send(rundown);
});

// #endregion operations on rundown entries =======================
