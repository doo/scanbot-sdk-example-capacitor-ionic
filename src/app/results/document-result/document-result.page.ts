import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ActionSheetController, IonicModule, NavController } from '@ionic/angular';

import { CommonUtils } from '../../utils/common-utils';
import { FileUtils } from '../../utils/file-utils';
import { ImageUtils } from '../../utils/image-utils';
import { ScanbotUtils } from 'src/app/utils/scanbot-utils';

import {
  AddPageOptions,
  DocumentData,
  DocumentScanningFlow,
  OcrConfiguration,
  PageData,
  PdfConfiguration,
  ScanbotBinarizationFilter,
  ScanbotDocument,
  ScanbotPdfGenerator,
  ScanbotSDK,
  ScanbotTiffGenerator,
  TiffGeneratorParameters,
} from 'capacitor-plugin-scanbot-sdk';

interface PageDataResult {
  page: PageData;
  pagePreview: string;
}

@Component({
  selector: 'app-document-result',
  templateUrl: './document-result.page.html',
  styleUrls: ['./document-result.page.scss'],
  imports: [IonicModule, FormsModule],
})
export class DocumentResultPage implements OnInit {
  document!: DocumentData;
  pageImagePreviews: PageDataResult[] = [];

  private navController = inject(NavController);
  private utils = inject(CommonUtils);
  private scanbotUtils = inject(ScanbotUtils);
  private fileUtils = inject(FileUtils);
  private actionSheetCtrl = inject(ActionSheetController);
  private imageUtils = inject(ImageUtils);
  private activatedRoute = inject(ActivatedRoute);

  constructor() {}

  async ngOnInit() {
    this.activatedRoute.paramMap.subscribe(async (params) => {
      const documentUuid = params.get('documentUuid') as string;
      await this.loadDocument(documentUuid);
    });
  }

  async onPageSelect(page: PageData) {
    await this.navController.navigateForward(['/page-result', this.document.uuid, page.uuid]);
  }

  async onContinueScanning() {
    try {
      // Always make sure you have a valid license at runtime via ScanbotSDK.getLicenseInfo()
      if (!(await this.isLicenseValid())) {
        return;
      }
      /**
       * Create the document configuration object and
       * start the document scanner with the configuration and documentUUID
       */
      const configuration = new DocumentScanningFlow();
      configuration.documentUuid = this.document.uuid;
      configuration.cleanScanningSession = false;

      await ScanbotDocument.startScanner(configuration);

      this.loadDocument(this.document.uuid);
    } catch (e: any) {
      await this.utils.showErrorAlert(e.message);
    }
  }

  async onAddPage() {
    try {
      // Always make sure you have a valid license at runtime via ScanbotSDK.getLicenseInfo()
      if (!(await this.isLicenseValid())) {
        return;
      }

      // Select an image from the library
      const imageFileUri = await this.imageUtils.selectImageFromLibrary();
      if (!imageFileUri) {
        return;
      }

      await this.utils.showLoader();

      /** Add a page to the document */
      const options = new AddPageOptions();
      options.documentDetection = true;

      const documentResult = await ScanbotDocument.addPages({
        documentUuid: this.document.uuid,
        images: [imageFileUri],
        options: options,
      });
      /**
       * Handle the result
       */
      await this.updateCurrentDocument(documentResult);
    } catch (e: any) {
      await this.utils.showErrorAlert(e.message);
    } finally {
      await this.utils.dismissLoader();
    }
  }

  async onExport() {
    const actionSheet = await this.actionSheetCtrl.create({
      header: 'Save results as',
      buttons: [
        {
          text: 'PDF',
          handler: () => {
            this.onSavePDF(false);
          },
        },
        {
          text: 'PDF with OCR (Sandwiched PDF)',
          handler: () => {
            this.onSavePDF(true);
          },
        },
        {
          text: 'TIFF (1-bit B&W)',
          handler: () => {
            this.onSaveTiff(true);
          },
        },
        {
          text: 'TIFF (color)',
          handler: () => {
            this.onSaveTiff(false);
          },
        },
        {
          text: 'Cancel',
          role: 'cancel',
        },
      ],
    });
    await actionSheet.present();
  }

  async onSavePDF(sandwichedPDF: boolean = false) {
    try {
      // Always make sure you have a valid license at runtime via ScanbotSDK.getLicenseInfo()
      if (!(await this.isLicenseValid())) {
        return;
      }
      await this.utils.showLoader();

      const ocrConfiguration: OcrConfiguration | undefined = sandwichedPDF
        ? {
            engineMode: 'SCANBOT_OCR',
          }
        : undefined;

      const pdfConfiguration = new PdfConfiguration();
      pdfConfiguration.pageSize = 'A4';

      /**
       * Create a PDF with the provided option
       */
      const pdfFileUri = await ScanbotPdfGenerator.generateFromDocument({
        documentUuid: this.document.uuid,
        pdfConfiguration: pdfConfiguration,
        ocrConfiguration: ocrConfiguration,
      });
      await this.utils.dismissLoader();
      /**
       * Handle the result by displaying an action sheet
       */
      await this.fileUtils.openPdfFile(pdfFileUri);
    } catch (e: any) {
      await this.utils.showErrorAlert(e.message);
    } finally {
      await this.utils.dismissLoader();
    }
  }

  async onSaveTiff(binarized: boolean) {
    try {
      // Always make sure you have a valid license at runtime via ScanbotSDK.getLicenseInfo()
      if (!(await this.isLicenseValid())) {
        return;
      }
      await this.utils.showLoader();

      const tiffGeneratorParameters = new TiffGeneratorParameters();
      tiffGeneratorParameters.binarizationFilter = binarized
        ? new ScanbotBinarizationFilter()
        : null;
      tiffGeneratorParameters.dpi = 300;
      tiffGeneratorParameters.compression = binarized ? 'CCITT_T6' : 'ADOBE_DEFLATE'; // optional compression

      /**
       * Create a tiff file from the document
       */
      const tiffFileUri = await ScanbotTiffGenerator.generateFromDocument({
        documentUuid: this.document.uuid,
        tiffGeneratorParameters: tiffGeneratorParameters,
      });
      await this.utils.dismissLoader();
      /**
       * Handle the result by displaying an action sheet
       */
      await this.fileUtils.openTiffFile(tiffFileUri);
    } catch (e: any) {
      await this.utils.showErrorAlert(e.message);
    } finally {
      await this.utils.dismissLoader();
    }
  }

  private async updateCurrentDocument(updatedDocument: DocumentData) {
    this.document = updatedDocument;

    this.pageImagePreviews = await Promise.all(
      this.document.pages.map(
        async (page) =>
          ({
            page: page,
            pagePreview: await this.scanbotUtils.getPageDataPreview(page),
          }) as PageDataResult,
      ),
    );
  }

  private async loadDocument(id: string) {
    try {
      // Always make sure you have a valid license at runtime via ScanbotSDK.getLicenseInfo()
      if (!(await this.isLicenseValid())) {
        return;
      }

      /** Load the document from disc */
      const documentResult = await ScanbotSDK.Document.loadDocument(id);

      await this.updateCurrentDocument(documentResult);
    } catch (e: any) {
      await this.utils.showErrorAlert(e.message);
    }
  }

  private async isLicenseValid() {
    const licenseInfo = await ScanbotSDK.getLicenseInfo();

    if (licenseInfo.isValid) {
      // We have a valid (trial) license and can call other Scanbot SDK methods.
      // E.g. launch the Document Scanner
      return true;
    } else {
      // The license is not valid. We will return false and show the status
      this.utils.showWarningAlert(licenseInfo.licenseStatusMessage ?? 'Invalid License');
      return false;
    }
  }
}
