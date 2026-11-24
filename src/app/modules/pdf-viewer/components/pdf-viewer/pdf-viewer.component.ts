import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  Type,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { MatMiniFabAnchor } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { FsApiFile } from '@firestitch/api';
import { FsFile } from '@firestitch/file';

import { from, Observable, of } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

// Types only: a value import would put ng2-pdf-viewer, and the pdf.js it imports (about
// 500 KB), in the bundle of every screen that imports this component, shown or not.
import type { PdfViewerComponent, RenderTextMode } from 'ng2-pdf-viewer';


export type FsPdfViewerSource = string | ArrayBuffer | Blob | Uint8Array | URL | FsFile | FsApiFile;

@Component({
  selector: 'fs-pdf-viewer',
  templateUrl: './pdf-viewer.component.html',
  styleUrls: ['./pdf-viewer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    MatMiniFabAnchor,
    MatIcon,
  ],
  host: {
    '[style.background-color]': 'backgroundColor()',
  },
})
export class FsPdfViewerComponent {

  public pdf = input<FsPdfViewerSource>();
  public height = input<string | number>();
  public renderText = input(true);
  public zoomEnabled = input(true);
  public zoom = model(1);
  // Left unset, ng2-pdf-viewer uses its own default, RenderTextMode.ENABLED
  public renderTextMode = input<RenderTextMode>();
  public backgroundColor = input('rgb(232, 232, 235)');

  public pageRenderer = output();
  public init = output();

  public src = signal<string | Uint8Array>(null);
  public rendered = signal(false);
  public pdfViewer: PdfViewerComponent;

  private _viewerContainer = viewChild.required('viewer', { read: ViewContainerRef });
  private _viewerRef = signal<ComponentRef<PdfViewerComponent>>(null);
  private _destroyRef = inject(DestroyRef);

  constructor() {
    toObservable(this.pdf)
      .pipe(
        tap(() => this.rendered.set(false)),
        switchMap((pdf) => this._toSrc(pdf)),
        tap((src) => this.src.set(src)),
        takeUntilDestroyed(),
      )
      .subscribe();

    afterNextRender(() => this._loadViewer());

    // The viewer is created in code, so its inputs are passed here rather than bound in the template
    effect(() => {
      const viewerRef = this._viewerRef();
      if (!viewerRef) {
        return;
      }

      viewerRef.setInput('src', this.src());
      viewerRef.setInput('zoom', this.zoom());
      viewerRef.setInput('render-text', this.renderText());
      if (this.renderTextMode() !== undefined) {
        viewerRef.setInput('render-text-mode', this.renderTextMode());
      }
      viewerRef.location.nativeElement.classList.toggle('rendered', this.rendered());
    });
  }

  public zoomIn(): void {
    this.zoom.update((zoom) => zoom + .25);
  }

  public zoomOut(): void {
    this.zoom.update((zoom) => Math.max(zoom - .25, 0.1));
  }

  // ng2-pdf-viewer and pdf.js download as their own chunk, the first time a viewer is shown
  private _loadViewer(): void {
    from(import('ng2-pdf-viewer'))
      .pipe(
        tap((ng2PdfViewer) => this._createViewer(ng2PdfViewer.PdfViewerComponent)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe();
  }

  private _createViewer(viewerType: Type<PdfViewerComponent>): void {
    const viewerRef = this._viewerContainer().createComponent(viewerType);
    viewerRef.setInput('autoresize', true);
    viewerRef.setInput('original-size', false);
    this.pdfViewer = viewerRef.instance;

    this.pdfViewer.pageRendered
      .pipe(
        tap(() => this._pageRendered()),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe();

    this.pdfViewer.afterLoadComplete
      .pipe(
        tap(() => this.init.emit()),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe();

    this._viewerRef.set(viewerRef);
  }

  private _pageRendered(): void {
    this.rendered.set(true);
    this.pageRenderer.emit();
    this.pdfViewer.updateSize();
  }

  private _toSrc(pdf: FsPdfViewerSource): Observable<string | Uint8Array> {
    if (pdf instanceof FsApiFile) {
      return pdf.blob
        .pipe(switchMap((blob) => this._readBlob(blob)));
    }

    if (pdf instanceof FsFile) {
      return this._readBlob(pdf.file);
    }

    if (pdf instanceof Blob) {
      return this._readBlob(pdf);
    }

    if (pdf instanceof ArrayBuffer) {
      return of(new Uint8Array(pdf));
    }

    if (typeof pdf === 'string') {
      return of(pdf);
    }

    return of(null);
  }

  private _readBlob(blob: Blob): Observable<Uint8Array> {
    return new Observable((observer) => {
      const fileReader = new FileReader();
      fileReader.onload = () => {
        observer.next(new Uint8Array(fileReader.result as ArrayBuffer));
        observer.complete();
      };
      fileReader.onerror = (e) => {
        observer.error(e);
      };

      fileReader.readAsArrayBuffer(blob);
    });
  }
}
