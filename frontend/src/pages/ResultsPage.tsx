import React, { useState } from 'react';
import type { CategorizedTransaction } from '../lib/categorizer';
import { getCategoryList } from '../lib/categorizer';

interface ResultsPageProps {
  transactions: CategorizedTransaction[];
  onBack: () => void;
  onNext: () => void;
  onUpdateTransaction: (index: number, updates: Partial<CategorizedTransaction>) => void;
}

const ResultsPage: React.FC<ResultsPageProps> = ({ transactions, onBack, onNext, onUpdateTransaction }) => {
  const [sortBy, setSortBy] = useState<'Date' | 'Amount' | 'Category' | 'Confidence'>('Date');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValues, setEditingValues] = useState<Partial<CategorizedTransaction>>({});
  
  const types = ['Income', 'COGS', 'Expense', 'Fixed Cost', 'Variable Cost'];
  const behaviors = ['', 'Fixed', 'Variable', 'Seasonal'];
  const categories = getCategoryList();

  const startEditing = (index: number, tx: CategorizedTransaction) => {
    setEditingIndex(index);
    setEditingValues({
      Category: tx.Category,
      Type: tx.Type,
      Behavior: tx.Behavior,
    });
  };

  const saveEdit = () => {
    if (editingIndex !== null) {
      onUpdateTransaction(editingIndex, editingValues);
      setEditingIndex(null);
      setEditingValues({});
    }
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditingValues({});
  };

  // Get filtered, sorted transactions with their original indices
  const getOriginalIndex = (filteredTx: CategorizedTransaction): number => {
    return transactions.findIndex(tx => tx === filteredTx);
  };

  const filteredAndSortedTransactions = transactions
    .filter(tx => {
      const matchesCategory = filterCategory === 'All' || tx.Category === filterCategory;
      const matchesSearch = tx.Description.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'Date') {
        return new Date(a.Date || '').getTime() - new Date(b.Date || '').getTime();
      }
      if (sortBy === 'Amount') {
        return Math.abs(b.Amount) - Math.abs(a.Amount);
      }
      if (sortBy === 'Category') {
        return a.Category.localeCompare(b.Category);
      }
      if (sortBy === 'Confidence') {
        return b.Confidence - a.Confidence;
      }
      return 0;
    });

  const highConfidenceCount = transactions.filter(tx => tx.Confidence >= 0.9).length;
  const mediumConfidenceCount = transactions.filter(tx => tx.Confidence >= 0.8 && tx.Confidence < 0.9).length;
  const lowConfidenceCount = transactions.filter(tx => tx.Confidence < 0.8).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-green-50 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow-xl p-6 mb-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Categorized Transactions</h1>
            <div className="flex space-x-4">
              <button
                onClick={() => {
                  if (editMode && editingIndex !== null) {
                    saveEdit();
                  }
                  setEditMode(!editMode);
                }}
                className={`text-white px-4 py-2 rounded-md ${
                  editMode ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {editMode ? (editingIndex !== null ? 'Save Changes' : 'Done Editing') : 'Edit Transactions'}
              </button>
              {editMode && editingIndex !== null && (
                <button
                  onClick={cancelEdit}
                  className="bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600"
                >
                  Cancel
                </button>
              )}
              <button
                onClick={onBack}
                className="bg-gray-500 text-white px-4 py-2 rounded-md hover:bg-gray-600"
              >
                Back
              </button>
              <button
                onClick={onNext}
                className="bg-teal-600 text-white px-4 py-2 rounded-md hover:bg-teal-700"
              >
                View Dashboard
              </button>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-green-50 p-4 rounded-lg">
              <div className="text-2xl font-bold text-green-600">{transactions.length}</div>
              <div className="text-sm text-green-800">Total Transactions</div>
            </div>
            <div className="bg-blue-50 p-4 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{highConfidenceCount}</div>
              <div className="text-sm text-blue-800">High Confidence (≥90%)</div>
            </div>
            <div className="bg-yellow-50 p-4 rounded-lg">
              <div className="text-2xl font-bold text-yellow-600">{mediumConfidenceCount}</div>
              <div className="text-sm text-yellow-800">Medium Confidence (80-90%)</div>
            </div>
            <div className="bg-red-50 p-4 rounded-lg">
              <div className="text-2xl font-bold text-red-600">{lowConfidenceCount}</div>
              <div className="text-sm text-red-800">Low Confidence (&lt;80%)</div>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sort by</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="border border-gray-300 rounded-md px-3 py-2"
              >
                <option value="Date">Date</option>
                <option value="Amount">Amount</option>
                <option value="Category">Category</option>
                <option value="Confidence">Confidence</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Filter Category</label>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="border border-gray-300 rounded-md px-3 py-2"
              >
                <option value="All">All Categories</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search descriptions..."
                className="border border-gray-300 rounded-md px-3 py-2"
              />
            </div>
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto">
            <table className="min-w-full table-auto border-collapse">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Confidence</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Behavior</th>
                  {editMode && <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Action</th>}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredAndSortedTransactions.map((tx) => {
                  const originalIndex = getOriginalIndex(tx);
                  const isEditing = editingIndex === originalIndex;
                  return (
                    <tr 
                      key={originalIndex} 
                      className={`hover:bg-gray-50 ${isEditing ? 'bg-blue-50' : ''}`}
                    >
                      <td className="px-4 py-2 text-sm text-gray-900">{tx.Date}</td>
                      <td className="px-4 py-2 text-sm text-gray-900">{tx.Description}</td>
                      <td className="px-4 py-2 text-sm text-gray-900">
                        <span className={tx.Amount >= 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                          {tx.Amount >= 0 ? '+' : ''}{tx.Amount.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-sm">
                        {isEditing ? (
                          <select
                            value={editingValues.Category || tx.Category}
                            onChange={(e) =>
                              setEditingValues({
                                ...editingValues,
                                Category: e.target.value,
                              })
                            }
                            className="border border-gray-300 rounded px-2 py-1 w-full"
                          >
                            {categories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-gray-900">{tx.Category}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-900">
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          tx.Confidence >= 0.9 ? 'bg-green-100 text-green-800' :
                          tx.Confidence >= 0.8 ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {(tx.Confidence * 100).toFixed(0)}%
                        </span>
                      </td>
                      <td className="px-4 py-2 text-sm">
                        {isEditing ? (
                          <select
                            value={editingValues.Type || tx.Type}
                            onChange={(e) =>
                              setEditingValues({
                                ...editingValues,
                                Type: e.target.value,
                              })
                            }
                            className="border border-gray-300 rounded px-2 py-1 w-full"
                          >
                            {types.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-gray-900">{tx.Type}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-sm">
                        {isEditing ? (
                          <select
                            value={editingValues.Behavior || tx.Behavior || ''}
                            onChange={(e) =>
                              setEditingValues({
                                ...editingValues,
                                Behavior: e.target.value,
                              })
                            }
                            className="border border-gray-300 rounded px-2 py-1 w-full"
                          >
                            {behaviors.map((behavior) => (
                              <option key={behavior} value={behavior}>
                                {behavior || '—'}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-gray-900">{tx.Behavior || '—'}</span>
                        )}
                      </td>
                      {editMode && (
                        <td className="px-4 py-2 text-sm space-x-2">
                          {isEditing ? (
                            <>
                              <button
                                onClick={saveEdit}
                                className="bg-green-600 text-white px-3 py-1 rounded text-xs hover:bg-green-700"
                              >
                                Save
                              </button>
                              <button
                                onClick={cancelEdit}
                                className="bg-gray-400 text-white px-3 py-1 rounded text-xs hover:bg-gray-500"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => startEditing(originalIndex, tx)}
                              className="bg-blue-600 text-white px-3 py-1 rounded text-xs hover:bg-blue-700"
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResultsPage;