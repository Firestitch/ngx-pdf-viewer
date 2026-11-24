import { NgModule } from '@angular/core';

import { FsPdfViewerComponent } from './components/pdf-viewer/pdf-viewer.component';


// Published @firestitch/gallery, mail and pdf import this module; removing it breaks them on a patch release
@NgModule({
  imports: [
    FsPdfViewerComponent,
  ],
  exports: [
    FsPdfViewerComponent,
  ],
})
export class FsPdfViewerModule {

}
