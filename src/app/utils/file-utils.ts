import { Injectable, inject } from '@angular/core';
import { ActionSheetController } from '@ionic/angular';
import { Share } from '@capacitor/share';
import { FilePicker } from '@capawesome/capacitor-file-picker';
import { CommonUtils } from './common-utils';
import { FileViewer } from '@capacitor/file-viewer';

@Injectable({
  providedIn: 'root',
})
export class FileUtils {
  private utils = inject(CommonUtils);
  private actionSheetCtrl = inject(ActionSheetController);

  constructor() {}

  async selectPdfFile(): Promise<string | undefined> {
    try {
      const pdfFile = await FilePicker.pickFiles({
        types: ['application/pdf'],
        limit: 1,
        readData: false,
      });

      return pdfFile.files[0].path;
    } catch (e: any) {
      console.error(e.message);

      return undefined;
    }
  }

  async openPdfFile(fileURI?: string | undefined) {
    if (!fileURI) {
      await this.utils.showWarningAlert(`Cannot find PDF file at URI: ${fileURI}`);
      return;
    }
    await this.handleFile(fileURI, 'PDF');
  }

  async openTiffFile(fileURI?: string | undefined) {
    if (!fileURI) {
      await this.utils.showWarningAlert(`Cannot find TIFF file at URI: ${fileURI}`);
      return;
    }
    await this.handleFile(fileURI, 'TIFF');
  }

  private async handleFile(fileURI: string, fileType: string) {
    const action = await this.presentOpenShareActionSheet(fileType);
    if (action === 'open') {
      await this.openFile(fileURI);
    } else if (action === 'share') {
      await this.shareFile(fileURI);
    }
  }

  private async presentOpenShareActionSheet(
    fileType: string,
  ): Promise<'open' | 'share' | undefined> {
    const sheet = await this.actionSheetCtrl.create({
      buttons: [
        { text: `Preview ${fileType}`, data: 'open' },
        { text: `Share ${fileType}`, data: 'share' },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
    const { data } = await sheet.onDidDismiss();
    return data;
  }

  private async shareFile(fileURI: string) {
    try {
      await Share.share({ files: [fileURI] });
    } catch (e: any) {
      if (!/cancel/i.test(e?.message ?? '')) {
        throw e;
      }
    }
  }

  private async openFile(fileURI: string) {
    await FileViewer.openDocumentFromLocalPath({ path: fileURI });
  }
}
