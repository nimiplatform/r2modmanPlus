import { updateEcosystemReactives } from '../r2mm/ecosystem/EcosystemSchema';
import FsProvider from '../providers/generic/file/FsProvider';
import { NodeFsImplementation } from '../providers/node/fs/NodeFsImplementation';

export default async function bootEcosystem() {
  FsProvider.provide(() => NodeFsImplementation);
  await updateEcosystemReactives();
  FsProvider.provide(() => undefined as unknown as FsProvider);
}
