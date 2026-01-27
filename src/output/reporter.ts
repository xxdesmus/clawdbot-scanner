import { ScanRecord, ScanStats } from './database';
import * as fs from 'fs';
import * as path from 'path';

export interface ReportOptions {
  format: 'html' | 'json' | 'markdown';
  outputPath: string;
  includeCharts: boolean;
  theme: 'light' | 'dark';
  title?: string;
}

export interface ChartData {
  labels: string[];
  values: number[];
}

export class Reporter {
  /**
   * Generate a report in the specified format
   */
  generateReport(scans: ScanRecord[], stats: ScanStats, options: ReportOptions): void {
    let content: string;

    switch (options.format) {
      case 'html':
        content = this.generateHTML(scans, stats, options);
        break;
      case 'json':
        content = this.generateJSON(scans, stats);
        break;
      case 'markdown':
        content = this.generateMarkdown(scans, stats);
        break;
      default:
        throw new Error(`Unsupported format: ${options.format}`);
    }

    // Write to file
    fs.writeFileSync(options.outputPath, content, 'utf-8');
  }

  /**
   * Generate HTML report
   */
  generateHTML(scans: ScanRecord[], stats: ScanStats, options?: Partial<ReportOptions>): string {
    const theme = options?.theme || 'light';
    const title = options?.title || 'Clawdbot Scanner Report';
    const includeCharts = options?.includeCharts !== false;

    // Parse fingerprints and comparisons
    const parsedScans = scans.map(scan => ({
      ...scan,
      fingerprint: JSON.parse(scan.fingerprintJson),
      comparison: JSON.parse(scan.comparisonJson)
    }));

    // Generate chart data
    const methodChart = this.generateMethodChartData(parsedScans);
    const confidenceChart = this.generateConfidenceChartData(parsedScans);
    const timingChart = this.generateTimingChartData(parsedScans);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  ${includeCharts ? '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>' : ''}
  <style>
    ${this.getCSS(theme)}
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>${title}</h1>
      <p class="subtitle">Generated on ${new Date().toLocaleString()}</p>
    </header>

    <!-- Summary Statistics -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value">${stats.totalScans}</div>
        <div class="stat-label">Total Scans</div>
      </div>
      <div class="stat-card honeypot">
        <div class="stat-value">${stats.honeypotCount}</div>
        <div class="stat-label">Honeypots Detected</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.uniqueHosts}</div>
        <div class="stat-label">Unique Hosts</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.avgConfidence.toFixed(1)}%</div>
        <div class="stat-label">Avg Confidence</div>
      </div>
    </div>

    ${includeCharts ? this.renderCharts(methodChart, confidenceChart, timingChart) : ''}

    <!-- Scan Results Table -->
    <div class="table-container">
      <h2>Scan Results</h2>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Host</th>
            <th>Port</th>
            <th>Timestamp</th>
            <th>Honeypot</th>
            <th>Confidence</th>
            <th>Methods</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>
          ${parsedScans.map(scan => this.renderTableRow(scan)).join('')}
        </tbody>
      </table>
    </div>

    <!-- Detailed Results -->
    <div class="details-container">
      <h2>Detailed Results</h2>
      ${parsedScans.map(scan => this.renderDetailCard(scan)).join('')}
    </div>
  </div>

  ${includeCharts ? this.renderChartScripts(methodChart, confidenceChart, timingChart) : ''}
</body>
</html>`;
  }

  /**
   * Generate JSON report
   */
  generateJSON(scans: ScanRecord[], stats: ScanStats): string {
    const report = {
      generated: new Date().toISOString(),
      stats,
      scans: scans.map(scan => ({
        ...scan,
        fingerprint: JSON.parse(scan.fingerprintJson),
        comparison: JSON.parse(scan.comparisonJson)
      }))
    };

    return JSON.stringify(report, null, 2);
  }

  /**
   * Generate Markdown report
   */
  generateMarkdown(scans: ScanRecord[], stats: ScanStats): string {
    const lines: string[] = [];

    lines.push('# Clawdbot Scanner Report');
    lines.push('');
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    // Statistics
    lines.push('## Summary Statistics');
    lines.push('');
    lines.push(`- **Total Scans:** ${stats.totalScans}`);
    lines.push(`- **Honeypots Detected:** ${stats.honeypotCount}`);
    lines.push(`- **Unique Hosts:** ${stats.uniqueHosts}`);
    lines.push(`- **Average Confidence:** ${stats.avgConfidence.toFixed(1)}%`);
    lines.push(`- **Latest Scan:** ${stats.latestScanDate || 'N/A'}`);
    lines.push('');

    // Scan table
    lines.push('## Scan Results');
    lines.push('');
    lines.push('| ID | Host | Port | Date | Honeypot | Confidence | Duration |');
    lines.push('|----|------|------|------|----------|------------|----------|');

    scans.forEach(scan => {
      const date = new Date(scan.timestamp).toISOString().split('T')[0];
      const honeypot = scan.isHoneypot ? '✓' : '✗';
      lines.push(
        `| ${scan.id} | ${scan.host} | ${scan.port} | ${date} | ${honeypot} | ${scan.confidence.toFixed(1)}% | ${scan.scanDurationMs}ms |`
      );
    });

    lines.push('');

    // Detailed results
    lines.push('## Detailed Results');
    lines.push('');

    scans.forEach(scan => {
      const fingerprint = JSON.parse(scan.fingerprintJson);
      const comparison = JSON.parse(scan.comparisonJson);

      lines.push(`### Scan #${scan.id} - ${scan.host}:${scan.port}`);
      lines.push('');
      lines.push(`- **Timestamp:** ${scan.timestamp}`);
      lines.push(`- **Honeypot:** ${scan.isHoneypot ? 'Yes' : 'No'}`);
      lines.push(`- **Confidence:** ${scan.confidence.toFixed(1)}%`);
      lines.push(`- **Scan Duration:** ${scan.scanDurationMs}ms`);
      lines.push('');

      // Method coverage
      if (fingerprint.methodResults) {
        const total = Object.keys(fingerprint.methodResults).length;
        const implemented = Object.values(fingerprint.methodResults).filter((r: any) => r.success).length;
        lines.push(`- **Method Coverage:** ${implemented}/${total}`);
      }

      lines.push('');
    });

    return lines.join('\n');
  }

  /**
   * Generate method coverage chart data
   */
  private generateMethodChartData(scans: any[]): ChartData {
    const labels: string[] = [];
    const values: number[] = [];

    scans.slice(0, 10).forEach(scan => {
      labels.push(`${scan.host}:${scan.port}`);
      
      const methodResults = scan.fingerprint.methodResults || {};
      const implemented = Object.values(methodResults).filter((r: any) => r.success).length;
      const total = Object.keys(methodResults).length || 1;
      
      values.push((implemented / total) * 100);
    });

    return { labels, values };
  }

  /**
   * Generate confidence distribution chart data
   */
  private generateConfidenceChartData(scans: any[]): ChartData {
    const ranges = ['0-20%', '21-40%', '41-60%', '61-80%', '81-100%'];
    const counts = [0, 0, 0, 0, 0];

    scans.forEach(scan => {
      const conf = scan.confidence;
      if (conf <= 20) counts[0]++;
      else if (conf <= 40) counts[1]++;
      else if (conf <= 60) counts[2]++;
      else if (conf <= 80) counts[3]++;
      else counts[4]++;
    });

    return { labels: ranges, values: counts };
  }

  /**
   * Generate response timing chart data
   */
  private generateTimingChartData(scans: any[]): ChartData {
    const labels: string[] = [];
    const values: number[] = [];

    scans.slice(0, 10).forEach(scan => {
      labels.push(`Scan #${scan.id}`);
      values.push(scan.scanDurationMs);
    });

    return { labels, values };
  }

  /**
   * Render table row for a scan
   */
  private renderTableRow(scan: any): string {
    const methodResults = scan.fingerprint.methodResults || {};
    const implemented = Object.values(methodResults).filter((r: any) => r.success).length;
    const total = Object.keys(methodResults).length;

    const honeypotBadge = scan.isHoneypot 
      ? '<span class="badge badge-danger">✓ Honeypot</span>'
      : '<span class="badge badge-success">✗ Normal</span>';

    return `
      <tr>
        <td>${scan.id}</td>
        <td>${scan.host}</td>
        <td>${scan.port}</td>
        <td>${new Date(scan.timestamp).toLocaleString()}</td>
        <td>${honeypotBadge}</td>
        <td><span class="confidence-badge" style="background: ${this.getConfidenceColor(scan.confidence)}">${scan.confidence.toFixed(1)}%</span></td>
        <td>${implemented}/${total}</td>
        <td>${scan.scanDurationMs}ms</td>
      </tr>
    `;
  }

  /**
   * Render detailed card for a scan
   */
  private renderDetailCard(scan: any): string {
    const methodResults = scan.fingerprint.methodResults || {};
    const comparison = scan.comparison;

    const methodList = Object.entries(methodResults)
      .map(([method, result]: [string, any]) => {
        const status = result.success ? '✓' : '✗';
        const statusClass = result.success ? 'success' : 'error';
        return `<li class="${statusClass}">${status} ${method}</li>`;
      })
      .join('');

    return `
      <div class="detail-card">
        <h3>Scan #${scan.id} - ${scan.host}:${scan.port}</h3>
        <div class="detail-grid">
          <div>
            <strong>Timestamp:</strong> ${new Date(scan.timestamp).toLocaleString()}
          </div>
          <div>
            <strong>Honeypot:</strong> ${scan.isHoneypot ? 'Yes' : 'No'}
          </div>
          <div>
            <strong>Confidence:</strong> ${scan.confidence.toFixed(1)}%
          </div>
          <div>
            <strong>Duration:</strong> ${scan.scanDurationMs}ms
          </div>
        </div>
        <h4>Method Results</h4>
        <ul class="method-list">
          ${methodList}
        </ul>
      </div>
    `;
  }

  /**
   * Render charts section
   */
  private renderCharts(methodChart: ChartData, confidenceChart: ChartData, timingChart: ChartData): string {
    return `
    <div class="charts-grid">
      <div class="chart-container">
        <h3>Method Coverage</h3>
        <canvas id="methodChart"></canvas>
      </div>
      <div class="chart-container">
        <h3>Confidence Distribution</h3>
        <canvas id="confidenceChart"></canvas>
      </div>
      <div class="chart-container">
        <h3>Scan Duration</h3>
        <canvas id="timingChart"></canvas>
      </div>
    </div>
    `;
  }

  /**
   * Render chart initialization scripts
   */
  private renderChartScripts(methodChart: ChartData, confidenceChart: ChartData, timingChart: ChartData): string {
    return `
  <script>
    // Method Coverage Chart
    new Chart(document.getElementById('methodChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(methodChart.labels)},
        datasets: [{
          label: 'Method Coverage (%)',
          data: ${JSON.stringify(methodChart.values)},
          backgroundColor: 'rgba(54, 162, 235, 0.6)',
          borderColor: 'rgba(54, 162, 235, 1)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        scales: {
          y: {
            beginAtZero: true,
            max: 100
          }
        }
      }
    });

    // Confidence Distribution Chart
    new Chart(document.getElementById('confidenceChart'), {
      type: 'pie',
      data: {
        labels: ${JSON.stringify(confidenceChart.labels)},
        datasets: [{
          data: ${JSON.stringify(confidenceChart.values)},
          backgroundColor: [
            'rgba(255, 99, 132, 0.6)',
            'rgba(255, 159, 64, 0.6)',
            'rgba(255, 205, 86, 0.6)',
            'rgba(75, 192, 192, 0.6)',
            'rgba(54, 162, 235, 0.6)'
          ]
        }]
      },
      options: {
        responsive: true
      }
    });

    // Timing Chart
    new Chart(document.getElementById('timingChart'), {
      type: 'line',
      data: {
        labels: ${JSON.stringify(timingChart.labels)},
        datasets: [{
          label: 'Scan Duration (ms)',
          data: ${JSON.stringify(timingChart.values)},
          borderColor: 'rgba(75, 192, 192, 1)',
          backgroundColor: 'rgba(75, 192, 192, 0.2)',
          fill: true,
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        scales: {
          y: {
            beginAtZero: true
          }
        }
      }
    });
  </script>
    `;
  }

  /**
   * Get confidence color based on value
   */
  private getConfidenceColor(confidence: number): string {
    if (confidence >= 80) return '#dc3545';  // Red - High confidence honeypot
    if (confidence >= 60) return '#fd7e14';  // Orange
    if (confidence >= 40) return '#ffc107';  // Yellow
    if (confidence >= 20) return '#20c997';  // Teal
    return '#28a745';  // Green - Low confidence (normal)
  }

  /**
   * Get CSS styles for the report
   */
  private getCSS(theme: 'light' | 'dark'): string {
    const isDark = theme === 'dark';
    const bg = isDark ? '#1a1a1a' : '#f5f5f5';
    const cardBg = isDark ? '#2d2d2d' : '#ffffff';
    const text = isDark ? '#e0e0e0' : '#333333';
    const border = isDark ? '#404040' : '#ddd';

    return `
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        background: ${bg};
        color: ${text};
        line-height: 1.6;
      }
      .container {
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
      }
      header {
        text-align: center;
        margin-bottom: 40px;
        padding: 20px;
        background: ${cardBg};
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      }
      h1 { font-size: 2.5em; margin-bottom: 10px; }
      h2 { margin: 30px 0 20px; font-size: 1.8em; }
      h3 { margin: 20px 0 10px; font-size: 1.4em; }
      .subtitle { color: #888; font-size: 0.9em; }
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
        margin-bottom: 40px;
      }
      .stat-card {
        background: ${cardBg};
        padding: 30px;
        border-radius: 8px;
        text-align: center;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      }
      .stat-card.honeypot { border-left: 4px solid #dc3545; }
      .stat-value {
        font-size: 3em;
        font-weight: bold;
        color: #007bff;
      }
      .stat-card.honeypot .stat-value { color: #dc3545; }
      .stat-label {
        color: #888;
        text-transform: uppercase;
        font-size: 0.85em;
        letter-spacing: 1px;
      }
      .charts-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
        gap: 30px;
        margin-bottom: 40px;
      }
      .chart-container {
        background: ${cardBg};
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      }
      .table-container {
        background: ${cardBg};
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        overflow-x: auto;
        margin-bottom: 40px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th, td {
        padding: 12px;
        text-align: left;
        border-bottom: 1px solid ${border};
      }
      th {
        background: ${isDark ? '#404040' : '#f8f9fa'};
        font-weight: 600;
        text-transform: uppercase;
        font-size: 0.85em;
        letter-spacing: 0.5px;
      }
      tr:hover {
        background: ${isDark ? '#383838' : '#f8f9fa'};
      }
      .badge {
        padding: 4px 12px;
        border-radius: 12px;
        font-size: 0.85em;
        font-weight: 600;
      }
      .badge-danger {
        background: #dc3545;
        color: white;
      }
      .badge-success {
        background: #28a745;
        color: white;
      }
      .confidence-badge {
        padding: 4px 12px;
        border-radius: 12px;
        color: white;
        font-weight: 600;
        font-size: 0.85em;
      }
      .details-container {
        display: grid;
        gap: 20px;
      }
      .detail-card {
        background: ${cardBg};
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      }
      .detail-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 15px;
        margin: 15px 0;
      }
      .method-list {
        list-style: none;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 5px;
        margin-top: 10px;
      }
      .method-list li {
        padding: 5px 10px;
        border-radius: 4px;
        font-size: 0.9em;
      }
      .method-list li.success {
        background: rgba(40, 167, 69, 0.1);
        color: #28a745;
      }
      .method-list li.error {
        background: rgba(220, 53, 69, 0.1);
        color: #dc3545;
      }
      @media print {
        .charts-grid { page-break-inside: avoid; }
        .detail-card { page-break-inside: avoid; }
      }
      @media (max-width: 768px) {
        .charts-grid {
          grid-template-columns: 1fr;
        }
        h1 { font-size: 1.8em; }
        .stat-value { font-size: 2em; }
      }
    `;
  }
}
