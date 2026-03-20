import React, { useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

interface UploadPageProps {
  onTransactionsLoaded: (transactions: any[]) => void;
  onNext: () => void;
}

const UploadPage: React.FC<UploadPageProps> = ({ onTransactionsLoaded, onNext }) => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
    }
  };

  const parseFile = async (file: File): Promise<any[]> => {
    return new Promise((resolve, reject) => {
      const fileExtension = file.name.split('.').pop()?.toLowerCase();

      if (fileExtension === 'csv') {
        Papa.parse(file, {
          header: true,
          complete: (results) => {
            resolve(results.data as any[]);
          },
          error: (error) => reject(error),
        });
      } else if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(fileExtension || '')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);
          resolve(jsonData);
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsArrayBuffer(file);
      } else {
        reject(new Error('Unsupported file type. Please upload CSV or Excel files (.csv, .xlsx, .xls, .xlsm, .ods).'));
      }
    });
  };

  const handleUpload = async () => {
    if (!file) return;

    setLoading(true);
    setError(null);

    try {
      let transactions = await parseFile(file);

      // Filter out completely empty rows
      transactions = transactions.filter((tx: any) => {
        return Object.values(tx).some(val => val !== '' && val !== null && val !== undefined);
      });

      // Validate required columns
      if (transactions.length === 0) {
        throw new Error('No data found in file');
      }

      const firstRow = transactions[0];
      const columnNames = Object.keys(firstRow);
      
      // Find columns (case-insensitive, flexible matching)
      const findColumn = (names: string[], candidates: string[]): string | null => {
        const lowerCandidates = candidates.map(c => c.toLowerCase());
        return names.find(name => lowerCandidates.includes(name.toLowerCase())) || null;
      };

      const descColumn = findColumn(columnNames, ['Description', 'Desc', 'Transaction Description']);
      const amountColumn = findColumn(columnNames, ['Amount', 'Amt', 'Value', 'Transaction Amount']);
      const dateColumn = findColumn(columnNames, ['Date', 'Transaction Date', 'Trans Date']);

      if (!descColumn || !amountColumn) {
        const available = columnNames.join(', ');
        throw new Error(
          `Missing required columns. Expected "Description" and "Amount" columns.\n` +
          `Found columns: ${available}\n` +
          `Please ensure your CSV has Description and Amount columns.`
        );
      }

      // Ensure Amount is number and map to standard column names
      const processedTransactions = transactions.map((tx: any) => ({
        Date: dateColumn ? (tx[dateColumn] || '') : '',
        Description: tx[descColumn]?.toString() || '',
        Amount: parseFloat(tx[amountColumn] || 0),
      })).filter(tx => tx.Description && !isNaN(tx.Amount));

      if (processedTransactions.length === 0) {
        throw new Error('No valid transactions found after parsing');
      }

      console.log(`Loaded ${processedTransactions.length} transactions from file`);
      onTransactionsLoaded(processedTransactions);
      onNext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-green-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
        <h1 className="text-3xl font-bold text-center text-gray-800 mb-8">
          Upload Transactions
        </h1>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select a spreadsheet file
            </label>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.xlsm,.ods"
              onChange={handleFileChange}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
            />
          </div>

          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md mt-4">
              <div className="flex">
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">Upload Error</h3>
                  <div className="mt-2 text-sm text-red-700 whitespace-pre-wrap">
                    {error}
                  </div>
                </div>
              </div>
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={!file || loading}
            className="w-full bg-teal-600 text-white py-3 px-4 rounded-md hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {loading ? 'Processing...' : 'Upload & Process'}
          </button>
        </div>

        <div className="mt-6 text-sm text-gray-600">
          <p className="mb-2">File requirements:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Supported formats: CSV, Excel (.xlsx, .xls, .xlsm), ODS</li>
            <li>Columns: Description, Amount (required)</li>
            <li>Optional: Date column</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default UploadPage;