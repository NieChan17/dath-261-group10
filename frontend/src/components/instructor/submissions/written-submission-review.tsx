"use client";

import { Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatFileSize } from "@/lib/instructor-material";
import type { AssignmentReview } from "@/lib/instructor-submissions";

function AttachmentDownload({ url, fileName }: { url: string; fileName: string }) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setDownloading(true);
    setFailed(false);

    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw new Error("Attachment download failed.");

      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-start gap-2">
      <Button type="button" variant="outline" size="sm" className="written-submission-review__file-link_01 gap-2"
        onClick={download} disabled={downloading} aria-label={downloading ? `Downloading ${fileName}` : `Download ${fileName}`}>
        {downloading ? "Downloading…" : "Download attachment"} <Download aria-hidden="true" className="h-3.5 w-3.5" />
      </Button>
      {failed && <p role="alert" className="text-sm text-destructive">Could not download attachment. Try again.</p>}
    </div>
  );
}

export function WrittenSubmissionReview({ submission }: { submission: AssignmentReview }) {
  return (
    <Card data-component="WrittenSubmissionReview" className="written-submission-review__container_01 min-w-0 rounded-[15px]">
      <CardHeader className="written-submission-review__header_01">
        <h2 className="written-submission-review__title_01 font-display text-lg font-bold">Written response</h2>
      </CardHeader>
      <CardContent className="written-submission-review__content_01 space-y-6">
        <p className="written-submission-review__answer_01 whitespace-pre-wrap break-words text-sm leading-relaxed">
          Submission notes are unavailable in the instructor API.
        </p>
        <section aria-labelledby="written-attachments-title" className="written-submission-review__attachments_01 border-t border-border pt-5">
          <h3 id="written-attachments-title" className="written-submission-review__attachments-title_01 text-sm font-semibold">Attachments ({submission.attachments.length})</h3>
          {submission.attachments.length ? (
            <ul className="written-submission-review__attachment-list_01 mt-3 space-y-3">
              {submission.attachments.map((attachment) => (
                <li key={attachment.id} className="written-submission-review__attachment_01 flex min-w-0 flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="written-submission-review__file-info_01 min-w-0">
                    <p className="written-submission-review__file-name_01 break-all text-sm font-medium">{attachment.fileName}</p>
                    {attachment.sizeBytes > 0 && <p className="written-submission-review__file-meta_01 mt-1 break-all text-xs text-muted-foreground">{formatFileSize(attachment.sizeBytes)}</p>}
                  </div>
                  {attachment.upload?.originalFilename ? (
                    <AttachmentDownload url={attachment.url} fileName={attachment.upload.originalFilename} />
                  ) : (
                    <div className="flex shrink-0 flex-col items-start gap-2">
                      <Button asChild variant="outline" size="sm" className="written-submission-review__file-link_01 gap-2">
                        <a href={attachment.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${attachment.fileName} in a new tab`}>
                          Open attachment <ExternalLink aria-hidden="true" className="written-submission-review__external-icon_01 h-3.5 w-3.5" />
                        </a>
                      </Button>
                      {attachment.upload && <p className="text-sm text-muted-foreground">Original filename unavailable.</p>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="written-submission-review__no-attachments_01 mt-2 text-sm text-muted-foreground">No files were attached.</p>}
        </section>
      </CardContent>
    </Card>
  );
}
