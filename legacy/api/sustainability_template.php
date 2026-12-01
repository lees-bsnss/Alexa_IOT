<?php
// api/sustainability_template.php - Download sustainability report template
header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo "Access denied\n";
    exit;
}

// Simple CSV template (Excel compatible) for sustainability report
$filename = "sustainability_report_template_" . date('Y-m-d') . ".csv";
header("Content-Disposition: attachment; filename=\"{$filename}\"");
header("Cache-Control: no-cache, must-revalidate");
header("Expires: Sat, 26 Jul 1997 05:00:00 GMT");
header('Content-Type: text/csv; charset=UTF-8');

$output = fopen('php://output', 'w');
fprintf($output, chr(0xEF).chr(0xBB).chr(0xBF)); // UTF-8 BOM

// Sheet 1: Cover Page Info
fputcsv($output, ['ECOBIN CSUCC - Sustainability Report Template']);
fputcsv($output, ['']);
fputcsv($output, ['Section', 'Field', 'Value/Notes']);
fputcsv($output, ['Reporting Period', 'Start Date', '']);
fputcsv($output, ['Reporting Period', 'End Date', '']);
fputcsv($output, ['Reporting Period', 'Prepared By', '']);
fputcsv($output, ['Reporting Period', 'Date Prepared', '']);
fputcsv($output, ['']);

fputcsv($output, ['WASTE GENERATION SUMMARY']);
fputcsv($output, ['Category', 'Total Detections', 'Weight Estimate (kg)', 'Percentage', 'Notes']);
fputcsv($output, ['Plastic', '', '', '', '']);
fputcsv($output, ['Paper', '', '', '', '']);
fputcsv($output, ['Biodegradable', '', '', '', '']);
fputcsv($output, ['Total', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['PLASTIC WASTE RECORDS']);
fputcsv($output, ['Date', 'Compartment', 'Fill Level (%)', 'Sensor Distance (cm)', 'Weight Estimate (kg)', 'Collection Status', 'Notes']);
fputcsv($output, ['', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['PAPER WASTE RECORDS']);
fputcsv($output, ['Date', 'Compartment', 'Fill Level (%)', 'Sensor Distance (cm)', 'Weight Estimate (kg)', 'Collection Status', 'Notes']);
fputcsv($output, ['', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['BIODEGRADABLE WASTE RECORDS']);
fputcsv($output, ['Date', 'Compartment', 'Fill Level (%)', 'Sensor Distance (cm)', 'Weight Estimate (kg)', 'Collection Status', 'Notes']);
fputcsv($output, ['', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['WASTE MONITORING OBSERVATIONS']);
fputcsv($output, ['Date', 'Observation Type', 'Compartment', 'Description', 'Action Taken', 'Responsible Personnel', 'Follow-up Required']);
fputcsv($output, ['', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['COLLECTION AND MAINTENANCE ACTIVITIES']);
fputcsv($output, ['Date', 'Activity Type', 'Compartment/Equipment', 'Description', 'Performed By', 'Duration (hrs)', 'Parts Replaced', 'Cost', 'Status']);
fputcsv($output, ['', '', '', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['SUSTAINABILITY-RELATED OBSERVATIONS AND REMARKS']);
fputcsv($output, ['Date', 'Category', 'Observation', 'Impact Assessment', 'Recommended Action', 'Priority', 'Assigned To', 'Target Date', 'Status']);
fputcsv($output, ['', '', '', '', '', '', '', '', '']);
fputcsv($output, ['']);

fputcsv($output, ['']);
fputcsv($output, ['INSTRUCTIONS FOR USE']);
fputcsv($output, ['1. Fill in the Reporting Period section with the start and end dates of the reporting period.']);
fputcsv($output, ['2. Waste Generation Summary: Enter total detections and weight estimates for each category.']);
fputcsv($output, ['3. Waste Records: Record daily fill levels, sensor readings, and collection status for each compartment.']);
fputcsv($output, ['4. Monitoring Observations: Document any anomalies, sensor issues, or operational observations.']);
fputcsv($output, ['5. Collection & Maintenance: Log all collection runs and maintenance activities performed.']);
fputcsv($output, ['5. Sustainability Observations: Record environmental impact observations and improvement recommendations.']);
fputcsv($output, ['6. This is a BLANK TEMPLATE - do not treat sample data as actual records.']);
fputcsv($output, ['7. Export to PDF after filling for official submission.']);

fclose($output);
exit;