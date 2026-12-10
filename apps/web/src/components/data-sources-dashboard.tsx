"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { FileUp, Radio, Sparkles } from "lucide-react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge, statusToneFromState } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { API_BASE_URL, ApiError, getJson, postShowcaseSimulated } from "@/lib/api";
import { SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import { formatDisposition, formatEventType, formatIdentifier } from "@/lib/presentation/format";
import type { CsvImportList, IngestionStats, SourceSubmissionList } from "@/lib/types";
import { cn, formatCount, formatUtc } from "@/lib/utils";

function submissionTone(status: string) {
  if (status === "published" || status === "published_to_kafka") return "ok" as const;
  if (status.includes("fail") || status === "rejected") return "bad" as const;
  return statusToneFromState(status);
}

export function DataSourcesDashboard() {
  const [submissions, setSubmissions] = useState<SourceSubmissionList | null>(null);
  const [imports, setImports] = useState<CsvImportList | null>(null);
  const [stats, setStats] = useState<IngestionStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [resumeMessage, setResumeMessage] = useState<string | null>(null);
  const [openImport, setOpenImport] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<{ row_number: number; status: string; error_detail: string | null }[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    const [nextSubmissions, nextImports, nextStats] = await Promise.all([
      getJson<SourceSubmissionList>("/api/v1/ingestion/submissions?limit=20"),
      getJson<CsvImportList>("/api/v1/ingestion/imports?limit=20"),
      getJson<IngestionStats>("/api/v1/ingestion/stats"),
    ]);
    setSubmissions(nextSubmissions);
    setImports(nextImports);
    setStats(nextStats);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        await refresh();
        if (!cancelled) setError(null);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    const interval = refreshIntervalMs(5000);
    const timer = interval ? window.setInterval(() => void load(), interval) : null;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  function assignFile(file: File | null) {
    if (!fileInputRef.current) return;
    const dataTransfer = new DataTransfer();
    if (file) dataTransfer.items.add(file);
    fileInputRef.current.files = dataTransfer.files;
    setFileName(file?.name ?? null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setUploadMessage(null);
    if (SHOWCASE_MODE) {
      const simulated = await postShowcaseSimulated(
        "CSV upload validated in the browser only. Rows were not published to Kafka.",
      );
      setUploadMessage(`Simulated: ${simulated.detail}`);
      formElement.reset();
      setFileName(null);
      return;
    }
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${API_BASE_URL}/api/v1/ingestion/imports`, { method: "POST", body: new FormData(formElement) });
      text = await response.text();
    } catch {
      setUploadMessage("The upload result could not be confirmed. Check import history before retrying.");
      return;
    }
    if (response.status === 401 || response.status === 403) {
      setUploadMessage(response.status === 401 ? "Sign in to upload a CSV." : "CSV upload requires the operator or admin role.");
      return;
    }
    if (response.status === 502 || response.status === 504) {
      setUploadMessage("The upload result could not be confirmed. Check import history before retrying.");
      return;
    }
    setUploadMessage(
      response.ok
        ? "Upload accepted. Kafka publication continues after this response; downstream persistence is separate."
        : `Import rejected (${response.status}): ${text}`,
    );
    if (response.ok) {
      formElement.reset();
      setFileName(null);
      try {
        await refresh();
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      }
    }
  }

  async function showErrors(importId: string) {
    if (openImport === importId) {
      setOpenImport(null);
      return;
    }
    setOpenImport(importId);
    setImportErrors([]);
    setImportError(null);
    try {
      const body = await getJson<{ rows: { row_number: number; status: string; error_detail: string | null }[] }>(
        `/api/v1/ingestion/imports/${importId}`,
      );
      setImportErrors(body.rows.filter((row) => row.status !== "published" && row.status !== "publishing"));
    } catch (caught) {
      setImportError(caught instanceof ApiError ? caught.message : "The import detail request failed.");
    }
  }

  async function resume(importId: string) {
    setResumeMessage(null);
    if (SHOWCASE_MODE) {
      const simulated = await postShowcaseSimulated(`Resume for import ${importId} is simulated. No Kafka publish occurred.`);
      setResumeMessage(`Simulated: ${simulated.detail}`);
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/ingestion/imports/${importId}/publish`, { method: "POST" });
      if (response.status === 401 || response.status === 403) {
        setResumeMessage("An admin session or API client with the admin token is required to resume publishing.");
        return;
      }
      if (response.status === 502 || response.status === 504) {
        setResumeMessage("The resume result could not be confirmed. Check import status before retrying.");
        return;
      }
      setResumeMessage(
        response.ok
          ? "Resume accepted. Rows still marked publishing will be sent to Kafka."
          : `Resume failed (${response.status}): ${await response.text()}`,
      );
    } catch {
      setResumeMessage("The resume result could not be confirmed. Check import status before retrying.");
    }
  }

  if (loading) {
    return (
      <PageFrame title="Data sources" description="Loading source submissions…">
        <PageSection className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton className="h-40 rounded-xl" key={index} />
          ))}
        </PageSection>
      </PageFrame>
    );
  }

  if (error && !submissions) {
    return (
      <PageFrame title="Data sources">
        <PageSection>
          <Alert variant="destructive">
            <AlertTitle>Data sources unavailable</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </PageSection>
      </PageFrame>
    );
  }

  const latestImport = imports?.items[0];

  return (
    <PageFrame
      title="Data sources"
      description="Operational ingestion hub — REST, CSV, and synthetic producers with auditable outcomes"
      aside={<StatusBadge tone="info">3 channels</StatusBadge>}
    >
      {error && submissions ? (
        <PageSection>
          <Alert>
            <AlertTitle>Refresh delayed</AlertTitle>
            <AlertDescription>The latest refresh failed. Figures below are the previous response. {error}</AlertDescription>
          </Alert>
        </PageSection>
      ) : null}

      <PageSection>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <Radio className="text-muted-foreground size-5 shrink-0" aria-hidden />
              <StatusBadge tone="ok">Available</StatusBadge>
            </CardHeader>
            <CardHeader className="pt-0">
              <CardTitle className="text-base">REST API</CardTitle>
              <CardDescription>JSON event ingestion</CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col items-start gap-0.5 border-t pt-4">
              <p className="text-2xl font-semibold tabular-nums">{formatCount(stats?.rest_events_published)}</p>
              <p className="text-muted-foreground text-xs">Broker acknowledgements recorded</p>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <FileUp className="text-muted-foreground size-5 shrink-0" aria-hidden />
              <StatusBadge tone="info">500 rows · 1 MiB</StatusBadge>
            </CardHeader>
            <CardHeader className="pt-0">
              <CardTitle className="text-base">CSV imports</CardTitle>
              <CardDescription>Validated bounded upload</CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col items-start gap-0.5 border-t pt-4">
              <p className="text-2xl font-semibold tabular-nums">{imports?.items.length ?? 0}</p>
              <p className="text-muted-foreground text-xs">Recorded imports in history</p>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <Sparkles className="text-muted-foreground size-5 shrink-0" aria-hidden />
              <StatusBadge tone="info">CLI profile</StatusBadge>
            </CardHeader>
            <CardHeader className="pt-0">
              <CardTitle className="text-base">Synthetic producer</CardTitle>
              <CardDescription>Reproducible commerce events</CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col items-start gap-0.5 border-t pt-4">
              <p className="text-2xl font-semibold tabular-nums">{formatCount(stats?.persisted_events)}</p>
              <p className="text-muted-foreground text-xs">Persisted records observed</p>
            </CardFooter>
          </Card>
        </div>
      </PageSection>

      <PageSection>
        <Alert>
          <AlertTitle>Trust boundary</AlertTitle>
          <AlertDescription>
            Kafka acknowledgement is not PostgreSQL persistence. CSV upload and resume are protected API actions.
          </AlertDescription>
        </Alert>
      </PageSection>

      <PageSection>
        <Tabs defaultValue="upload">
          <TabsList>
            <TabsTrigger value="upload">Upload</TabsTrigger>
            <TabsTrigger value="rest">REST contract</TabsTrigger>
            <TabsTrigger value="history">Import history</TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="mt-4 space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Upload a CSV</CardTitle>
                  <CardDescription>The API validates rows before publication</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={onSubmit} className="space-y-4">
                    <input
                      ref={fileInputRef}
                      id={fileInputId}
                      className="sr-only"
                      name="file"
                      type="file"
                      accept=".csv,text/csv"
                      required
                      aria-label="CSV file"
                      onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
                    />
                    <button
                      type="button"
                      className={cn(
                        "hover:bg-muted/50 flex w-full flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center transition-colors",
                        dragActive && "border-primary bg-primary/5",
                      )}
                      onClick={() => fileInputRef.current?.click()}
                      onDragEnter={(event) => {
                        event.preventDefault();
                        setDragActive(true);
                      }}
                      onDragOver={(event) => event.preventDefault()}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragActive(false);
                        const file = event.dataTransfer.files?.[0];
                        if (file) assignFile(file);
                      }}
                    >
                      <FileUp className="text-muted-foreground size-8" aria-hidden />
                      <span className="font-medium">{fileName ?? "Choose a CSV file"}</span>
                      <span className="text-muted-foreground text-xs">CSV files up to 500 rows or 1 MiB</span>
                      <span className="text-primary text-sm font-medium">Browse files</span>
                    </button>
                    <ul className="text-muted-foreground list-inside list-disc text-xs">
                      <li>Validation errors are retained per row</li>
                      <li>Publication is asynchronous</li>
                    </ul>
                    <Button type="submit">Upload CSV</Button>
                    {uploadMessage ? (
                      <p className="text-muted-foreground text-xs" role="status">
                        {uploadMessage}
                      </p>
                    ) : null}
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Latest import status</CardTitle>
                  <CardDescription>Observed results from the ingestion API</CardDescription>
                </CardHeader>
                <CardContent>
                  {latestImport ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm">{latestImport.filename}</span>
                        <StatusBadge tone={statusToneFromState(latestImport.status)}>
                          {formatDisposition(latestImport.status)}
                        </StatusBadge>
                      </div>
                      <dl className="grid gap-2 text-sm">
                        <div className="flex justify-between gap-4">
                          <dt className="text-muted-foreground">Received (UTC)</dt>
                          <dd className="font-mono text-xs">{formatUtc(latestImport.received_at)}</dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-muted-foreground">Published rows</dt>
                          <dd>{latestImport.accepted_rows}</dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-muted-foreground">Rejected rows</dt>
                          <dd>{latestImport.rejected_rows}</dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-muted-foreground">Broker failures</dt>
                          <dd>{latestImport.publish_failed_rows}</dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <div className="bg-muted/40 flex flex-col gap-1 rounded-md border border-dashed px-3 py-3">
                      <p className="text-sm font-medium">No imports yet</p>
                      <p className="text-muted-foreground text-xs">
                        Upload a CSV to see validation results and publication status here. Showcase mode does not invent history.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="rest" className="mt-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">REST ingestion</CardTitle>
                  <CardDescription>The live API contract is the source of truth</CardDescription>
                </CardHeader>
                <CardContent>
                  <pre className="bg-muted overflow-x-auto rounded-lg border p-4 font-mono text-xs">
                    {`POST /api/v1/ingestion/events\nContent-Type: application/json\n\n{ event_type, occurred_at, payload }`}
                  </pre>
                  <p className="text-muted-foreground mt-4 text-sm">
                    Broker acknowledgement is recorded in submissions. Authentication and role policy are enforced by the API.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Submission lifecycle</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3 text-sm">
                    <div className="flex justify-between gap-4 border-b pb-2">
                      <dt className="text-muted-foreground">Accepted</dt>
                      <dd>Acknowledged by Kafka</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b pb-2">
                      <dt className="text-muted-foreground">Persistence</dt>
                      <dd>Asynchronous consumer</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b pb-2">
                      <dt className="text-muted-foreground">Rejected payload</dt>
                      <dd>Retained with detail</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Administrative actions</dt>
                      <dd>Protected route</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="history" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent submissions</CardTitle>
                <CardDescription>REST events acknowledged by the broker</CardDescription>
              </CardHeader>
              <CardContent>
                {submissions?.items.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Received (UTC)</TableHead>
                        <TableHead>Channel</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Event</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {submissions.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono text-xs">{formatUtc(item.received_at)}</TableCell>
                          <TableCell>{formatIdentifier(item.channel)}</TableCell>
                          <TableCell>
                            <StatusBadge tone={submissionTone(item.status)}>{formatDisposition(item.status)}</StatusBadge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {item.event_type ? formatEventType(item.event_type) : "—"}
                            {item.detail ? <p className="text-muted-foreground mt-1 font-sans text-xs">{item.detail}</p> : null}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground text-sm">No REST submissions have been recorded.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">CSV imports</CardTitle>
                <CardDescription>Errors and resume actions from live import records</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {resumeMessage ? (
                  <p className="text-amber-800 text-xs dark:text-amber-300" role="status">
                    {resumeMessage}
                  </p>
                ) : null}
                {imports?.items.length ? (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Received (UTC)</TableHead>
                          <TableHead>File</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Published</TableHead>
                          <TableHead>Rejected</TableHead>
                          <TableHead>Broker failures</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {imports.items.map((item) => (
                          <TableRow key={item.import_id}>
                            <TableCell className="font-mono text-xs">{formatUtc(item.received_at)}</TableCell>
                            <TableCell className="font-mono text-xs">{item.filename}</TableCell>
                            <TableCell>
                              <StatusBadge tone={statusToneFromState(item.status)}>
                                {formatDisposition(item.status)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell>{item.accepted_rows}</TableCell>
                            <TableCell>{item.rejected_rows}</TableCell>
                            <TableCell>{item.publish_failed_rows}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => void showErrors(item.import_id)}>
                                  {openImport === item.import_id ? "Hide" : "Errors"}
                                </Button>
                                {item.status !== "completed" ? (
                                  <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => void resume(item.import_id)}>
                                    Resume
                                  </Button>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {openImport ? <ImportErrorsPanel error={importError} rows={importErrors} /> : null}
                  </>
                ) : (
                  <p className="text-muted-foreground text-sm">No CSV imports have been recorded.</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </PageSection>
    </PageFrame>
  );
}

function ImportErrorsPanel({
  error,
  rows,
}: {
  error: string | null;
  rows: { row_number: number; status: string; error_detail: string | null }[];
}) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (!rows.length) {
    return <p className="text-muted-foreground text-sm">No rejected or failed rows are stored for this import.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Row</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Validation or broker detail</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.row_number}>
            <TableCell>{row.row_number}</TableCell>
            <TableCell>
              <StatusBadge tone={statusToneFromState(row.status)}>{formatDisposition(row.status)}</StatusBadge>
            </TableCell>
            <TableCell className="text-sm">{row.error_detail ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}