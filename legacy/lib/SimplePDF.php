<?php
// Simple PDF class for report generation (subset of FPDF)
class SimplePDF {
    protected $pages = [];
    protected $currentPage = 0;
    protected $x = 10;
    protected $y = 10;
    protected $pageWidth = 210;
    protected $pageHeight = 297;
    protected $margin = 10;
    protected $fontFamily = 'Helvetica';
    protected $fontStyle = '';
    protected $fontSize = 12;
    protected $textColor = [0, 0, 0];
    protected $fillColor = [255, 255, 255];
    protected $drawColor = [0, 0, 0];
    protected $lineWidth = 0.2;

    public function __construct() {
        $this->addPage();
    }

    public function addPage() {
        $this->pages[] = [
            'content' => '',
            'images' => []
        ];
        $this->currentPage = count($this->pages) - 1;
        $this->x = $this->margin;
        $this->y = $this->margin;
    }

    public function setFont($family, $style = '', $size = 12) {
        $this->fontFamily = $family;
        $this->fontStyle = $style;
        $this->fontSize = $size;
    }

    public function setTextColor($r, $g, $b) {
        $this->textColor = [$r, $g, $b];
    }

    public function setFillColor($r, $g, $b) {
        $this->fillColor = [$r, $g, $b];
    }

    public function setDrawColor($r, $g, $b) {
        $this->drawColor = [$r, $g, $b];
    }

    public function setLineWidth($width) {
        $this->lineWidth = $width;
    }

    public function getStringWidth($text) {
        // Approximate width calculation
        $fontSizes = [
            'Helvetica' => 0.5,
            'Helvetica-Bold' => 0.55,
            'Helvetica-Oblique' => 0.5,
            'Helvetica-BoldOblique' => 0.55,
        ];
        $familyKey = $this->fontFamily . ($this->fontStyle === 'B' ? '-Bold' : '') . ($this->fontStyle === 'I' ? '-Oblique' : '');
        $charWidth = $fontSizes[$familyKey] ?? 0.5;
        return strlen($text) * $this->fontSize * $charWidth;
    }

    public function cell($w, $h = 0, $txt = '', $border = 0, $ln = 0, $align = 'L', $fill = false) {
        $page = &$this->pages[$this->currentPage];
        $style = '';
        if ($this->fontStyle === 'B') $style .= 'font-weight:bold;';
        if ($this->fontStyle === 'I') $style .= 'font-style:italic;';
        
        $color = sprintf('rgb(%d,%d,%d)', ...$this->textColor);
        $bgColor = $fill ? sprintf('rgb(%d,%d,%d)', ...$this->fillColor) : 'transparent';
        $borderStyle = $border ? '1px solid rgb(' . implode(',', $this->drawColor) . ')' : 'none';
        
        $cellContent = "<div style='display:inline-block;width:{$w}mm;height:{$h}mm;line-height:{$h}mm;text-align:{$align};font-family:{$this->fontFamily},sans-serif;font-size:{$this->fontSize}pt;$style;color:$color;background:$bgColor;border:$borderStyle;box-sizing:border-box;float:left;'>" . htmlspecialchars($txt) . "</div>";
        
        $page['content'] .= $cellContent;
        
        if ($ln) {
            $this->x = $this->margin;
            $this->y += $h;
            $page['content'] .= "<div style='clear:both;'></div>";
        } else {
            $this->x += $w;
        }
    }

    public function ln($h = null) {
        if ($h === null) $h = $this->fontSize * 1.5;
        $this->y += $h;
        $this->x = $this->margin;
        $this->pages[$this->currentPage]['content'] .= "<div style='clear:both;height:{$h}mm;'></div>";
    }

    public function multiCell($w, $h, $txt, $border = 0, $align = 'J', $fill = false) {
        $lines = explode("\n", $txt);
        foreach ($lines as $line) {
            $this->cell($w, $h, $line, $border, 1, $align, $fill);
        }
    }

    public function header($title) {
        $this->setFont('Helvetica', 'B', 16);
        $this->setTextColor(0, 63, 56);
        $this->cell(190, 10, $title, 0, 1, 'C');
        $this->setDrawColor(0, 63, 56);
        $this->setLineWidth(0.5);
        $this->cell(190, 0.5, '', 1, 1);
        $this->ln(5);
    }

    public function footer($text = '') {
        $this->setY(-15);
        $this->setFont('Helvetica', 'I', 8);
        $this->setTextColor(128, 128, 128);
        $this->cell(190, 10, $text . ' | Page ' . ($this->currentPage + 1), 0, 0, 'C');
    }

    public function setY($y) {
        $this->y = $y;
    }

    public function getY() {
        return $this->y;
    }

    public function table($headers, $data, $colWidths = null) {
        if (!$colWidths) {
            $colWidths = array_fill(0, count($headers), 190 / count($headers));
        }
        
        // Header
        $this->setFont('Helvetica', 'B', 9);
        $this->setFillColor(0, 63, 56);
        $this->setTextColor(255, 255, 255);
        foreach ($headers as $i => $header) {
            $this->cell($colWidths[$i], 7, $header, 1, 0, 'C', true);
        }
        $this->ln();
        
        // Data
        $this->setFont('Helvetica', '', 8);
        $this->setTextColor(0, 0, 0);
        $fill = false;
        foreach ($data as $row) {
            if ($fill) {
                $this->setFillColor(240, 248, 245);
            } else {
                $this->setFillColor(255, 255, 255);
            }
            foreach ($row as $i => $cell) {
                $this->cell($colWidths[$i], 6, $cell, 1, 0, 'L', $fill);
            }
            $this->ln();
            $fill = !$fill;
        }
    }

    public function output($dest = 'S') {
        $html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>ECOBIN Report</title>';
        $html .= '<style>
            @page { margin: 15mm; size: A4; }
            body { font-family: Helvetica, Arial, sans-serif; margin: 0; padding: 0; }
            .page { page-break-after: always; padding: 15mm; }
            .page:last-child { page-break-after: auto; }
        </style></head><body>';
        
        foreach ($this->pages as $i => $page) {
            $html .= '<div class="page">' . $page['content'] . '</div>';
        }
        
        $html .= '</body></html>';
        
        if ($dest === 'D') {
            header('Content-Type: text/html; charset=UTF-8');
            header('Content-Disposition: attachment; filename="report.html"');
            echo $html;
        }
        return $html;
    }
}