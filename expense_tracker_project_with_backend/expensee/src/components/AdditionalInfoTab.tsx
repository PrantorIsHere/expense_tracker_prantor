import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { ControlPanel, PageBody, Sheet, Tag } from '@/components/erp';
import DatePicker from '@/components/DatePicker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  getTransactionHistory,
  saveTransactionHistory,
  getRentHistory,
  saveRentHistory,
  getGadgetWarranties,
  saveGadgetWarranties,
  type TransactionHistoryItem,
  type RentHistoryItem,
  type GadgetWarrantyItem,
} from '@/lib/additionalInfoStorage';
import { formatCurrency } from '@/lib/storage';
import { formatDateDhaka } from '@/lib/dhakaTime';
import { downloadExcel } from '@/lib/reportWorkbook';
import { historyReport, rentReport } from '@/lib/reportData';
import { generateTransactionReport, generateRentReport } from '@/lib/additionalReports';

export default function AdditionalInfoTab() {
  const [txItems, setTxItems] = useState<TransactionHistoryItem[]>([]);
  const [rentItems, setRentItems] = useState<RentHistoryItem[]>([]);
  const [gadgetItems, setGadgetItems] = useState<GadgetWarrantyItem[]>([]);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; type: 'transaction' | 'rent' | 'gadget' } | null>(null);

  // New row state for quick add
  const [newTxName, setNewTxName] = useState('');
  const [newTxAmount, setNewTxAmount] = useState('');

  const [newRentMonth, setNewRentMonth] = useState('');
  const [newRentAmount, setNewRentAmount] = useState('');
  const [newRentDate, setNewRentDate] = useState('');
  const [newRentNote, setNewRentNote] = useState('');
  const [newGadgetName, setNewGadgetName] = useState('');
  const [newGadgetProductId, setNewGadgetProductId] = useState('');
  const [newGadgetSerial, setNewGadgetSerial] = useState('');
  const [newGadgetPurchaseDate, setNewGadgetPurchaseDate] = useState('');
  const [newGadgetWarrantyMonths, setNewGadgetWarrantyMonths] = useState('');
  const [newGadgetNote, setNewGadgetNote] = useState('');
  const [gadgetSearchTerm, setGadgetSearchTerm] = useState('');

  useEffect(() => {
    (async () => {
      const [tx, rent, gadget] = await Promise.all([
        getTransactionHistory(),
        getRentHistory(),
        getGadgetWarranties(),
      ]);
      setTxItems(tx);
      setRentItems(rent);
      setGadgetItems(gadget);
    })();
  }, []);

  // Helpers
  const addTxItem = async () => {
    if (!newTxName || !newTxAmount) {
      toast.error('Add a name and an amount.');
      return;
    }
    const item: TransactionHistoryItem = {
      id: `tx-${Date.now()}`,
      name: newTxName,
      amount: parseFloat(newTxAmount || '0'),
    };
    const next = [...txItems, item];
    setTxItems(next);
    await saveTransactionHistory(next);
    setNewTxName('');
    setNewTxAmount('');
  };

  const updateTxItem = async (id: string, patch: Partial<TransactionHistoryItem>) => {
    const next = txItems.map((t) => (t.id === id ? { ...t, ...patch } : t));
    setTxItems(next);
    await saveTransactionHistory(next);
  };

  const removeTxItem = async (id: string) => {
    const next = txItems.filter((t) => t.id !== id);
    setTxItems(next);
    await saveTransactionHistory(next);
  };

  const addRentItem = async () => {
    if (!newRentMonth || !newRentAmount || !newRentDate) {
      toast.error('Add the month, amount and date paid.');
      return;
    }
    const item: RentHistoryItem = {
      id: `rent-${Date.now()}`,
      month: newRentMonth,
      amount: parseFloat(newRentAmount || '0'),
      date: newRentDate,
      deedNote: newRentNote || '',
    };
    const next = [...rentItems, item];
    setRentItems(next);
    await saveRentHistory(next);
    setNewRentMonth('');
    setNewRentAmount('');
    setNewRentDate('');
    setNewRentNote('');
  };

  const updateRentItem = async (id: string, patch: Partial<RentHistoryItem>) => {
    const next = rentItems.map((r) => (r.id === id ? { ...r, ...patch } : r));
    setRentItems(next);
    await saveRentHistory(next);
  };

  const removeRentItem = async (id: string) => {
    const next = rentItems.filter((r) => r.id !== id);
    setRentItems(next);
    await saveRentHistory(next);
  };

  const addGadgetItem = async () => {
    if (!newGadgetName || !newGadgetProductId || !newGadgetSerial || !newGadgetPurchaseDate || !newGadgetWarrantyMonths) {
      toast.error('Add the gadget, product ID, serial number, purchase date and warranty months.');
      return;
    }
    const item: GadgetWarrantyItem = {
      id: `gadget-${Date.now()}`,
      productId: newGadgetProductId,
      serialNumber: newGadgetSerial,
      name: newGadgetName,
      purchaseDate: newGadgetPurchaseDate,
      warrantyMonths: parseInt(newGadgetWarrantyMonths || '0', 10),
      note: newGadgetNote || '',
    };
    const next = [...gadgetItems, item];
    setGadgetItems(next);
    await saveGadgetWarranties(next);
    setNewGadgetName('');
    setNewGadgetProductId('');
    setNewGadgetSerial('');
    setNewGadgetPurchaseDate('');
    setNewGadgetWarrantyMonths('');
    setNewGadgetNote('');
  };

  const updateGadgetItem = async (id: string, patch: Partial<GadgetWarrantyItem>) => {
    const next = gadgetItems.map((g) => (g.id === id ? { ...g, ...patch } : g));
    setGadgetItems(next);
    await saveGadgetWarranties(next);
  };

  const removeGadgetItem = async (id: string) => {
    const next = gadgetItems.filter((g) => g.id !== id);
    setGadgetItems(next);
    await saveGadgetWarranties(next);
  };

  const getWarrantyEndDate = (item: GadgetWarrantyItem) => {
    const date = new Date(item.purchaseDate);
    if (Number.isNaN(date.getTime())) return null;
    date.setMonth(date.getMonth() + (item.warrantyMonths || 0));
    return date;
  };

  const getWarrantyStatus = (item: GadgetWarrantyItem) => {
    const endDate = getWarrantyEndDate(item);
    if (!endDate) {
      return {
        label: 'Invalid Date',
        detail: 'Check purchase date',
        variant: 'secondary' as const,
        className: '',
      };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    endDate.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (daysLeft < 0) {
      return {
        label: 'Expired',
        detail: `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago`,
        variant: 'destructive' as const,
        className: '',
      };
    }

    if (daysLeft <= 30) {
      return {
        label: 'Expiring soon',
        detail: `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`,
        variant: 'outline' as const,
        className: 'border-amber-500 bg-amber-50 text-amber-700',
      };
    }

    return {
      label: 'Active',
      detail: `${daysLeft} days left`,
      variant: 'outline' as const,
      className: 'border-green-600 bg-green-50 text-green-700',
    };
  };

  const filteredGadgets = gadgetItems.filter((item) => {
    const term = gadgetSearchTerm.trim().toLowerCase();
    if (!term) return true;

    return (
      item.productId.toLowerCase().includes(term) ||
      item.serialNumber.toLowerCase().includes(term) ||
      item.name.toLowerCase().includes(term)
    );
  });

  const totalAll = txItems.reduce((s, i) => s + i.amount, 0) + rentItems.reduce((s, i) => s + i.amount, 0);

  const downloadTxPDF = () => {
    generateTransactionReport(txItems);
  };

  const downloadRentPDF = () => {
    generateRentReport(rentItems);
  };

  const downloadCsv = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const csvRows = [
      headers.join(','),
      ...rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadTxCSV = () => {
    downloadCsv(
      'transaction-history.csv',
      ['Serial No', 'Transaction Name', 'Amount'],
      txItems.map((item, index) => [index + 1, item.name, item.amount])
    );
  };

  const downloadRentCSV = () => {
    downloadCsv(
      'rent-history.csv',
      ['Month', 'Amount', 'Date', 'Deed With Homeowner'],
      rentItems.map((item) => [item.month, item.amount, item.date, item.deedNote])
    );
  };

  const downloadGadgetCSV = () => {
    downloadCsv(
      'gadget-warranties.csv',
      ['Product ID', 'Serial Number', 'Gadget Name', 'Purchase Date', 'Warranty Months', 'Warranty Ends', 'Status', 'Note'],
      gadgetItems.map((item) => {
        const endDate = getWarrantyEndDate(item);
        const status = getWarrantyStatus(item);
        return [
          item.productId,
          item.serialNumber,
          item.name,
          item.purchaseDate,
          item.warrantyMonths,
          endDate ? endDate.toLocaleDateString() : '',
          `${status.label} - ${status.detail}`,
          item.note,
        ];
      })
    );
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;

    if (pendingDelete.type === 'transaction') {
      removeTxItem(pendingDelete.id);
    } else if (pendingDelete.type === 'rent') {
      removeRentItem(pendingDelete.id);
    } else {
      removeGadgetItem(pendingDelete.id);
    }

    setPendingDelete(null);
  };

  const warrantyTone = (label: string) => (label === 'Expired' ? 'red' : label === 'Expiring soon' ? 'amber' : 'green');
  const rowDelete = (id: string, type: 'transaction' | 'rent' | 'gadget', name: string) => (
    <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400"
      onClick={() => setPendingDelete({ id, type })} aria-label={`Delete ${name || 'this entry'}`} title="Delete">
      <Trash2 className="h-4 w-4" />
    </Button>
  );

  return (
    <>
      <ControlPanel title="Additional info" />
      <PageBody>
        {/* Transaction history */}
        <Sheet
          title="Transaction history"
          note={`Total ${formatCurrency(txItems.reduce((s, i) => s + i.amount, 0))}`}
          actions={
            <>
              <Button size="sm" variant="secondary" onClick={downloadTxCSV}>CSV</Button>
              <Button size="sm" variant="secondary" onClick={downloadTxPDF}>PDF</Button>
              <Button size="sm" variant="secondary" onClick={() => downloadExcel(historyReport(txItems))}>Excel</Button>
            </>
          }
          bodyClassName="overflow-x-auto"
        >
          <form className="grid grid-cols-1 items-end gap-3 border-b p-4 md:grid-cols-[1fr_12rem_auto]" onSubmit={(e) => { e.preventDefault(); addTxItem(); }}>
            <div>
              <Label htmlFor="txName">Name</Label>
              <Input id="txName" value={newTxName} onChange={(e) => setNewTxName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="txAmount">Amount</Label>
              <Input id="txAmount" type="number" inputMode="decimal" step="0.01" value={newTxAmount} onChange={(e) => setNewTxAmount(e.target.value)} />
            </div>
            <Button type="submit"><Plus className="h-4 w-4" aria-hidden />Add</Button>
          </form>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 pl-4">No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="w-48">Amount</TableHead>
                <TableHead className="w-16 pr-3"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {txItems.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No entries yet.</TableCell></TableRow>
              ) : txItems.map((item, idx) => (
                <TableRow key={item.id}>
                  <TableCell className="pl-4 tabular-nums text-muted-foreground">{idx + 1}</TableCell>
                  <TableCell>
                    <Input className="h-8" aria-label={`Name, entry ${idx + 1}`} value={item.name}
                      onChange={(e) => updateTxItem(item.id, { name: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Input className="h-8 tabular-nums" aria-label={`Amount, entry ${idx + 1}`} type="number" step="0.01" value={item.amount.toString()}
                      onChange={(e) => updateTxItem(item.id, { amount: parseFloat(e.target.value || '0') })} />
                  </TableCell>
                  <TableCell className="pr-3 text-right">{rowDelete(item.id, 'transaction', item.name)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Sheet>

        {/* House rent */}
        <Sheet
          title="House rent"
          note={`Total ${formatCurrency(rentItems.reduce((s, i) => s + i.amount, 0))}`}
          actions={
            <>
              <Button size="sm" variant="secondary" onClick={downloadRentCSV}>CSV</Button>
              <Button size="sm" variant="secondary" onClick={downloadRentPDF}>PDF</Button>
              <Button size="sm" variant="secondary" onClick={() => downloadExcel(rentReport(rentItems))}>Excel</Button>
            </>
          }
          bodyClassName="overflow-x-auto"
        >
          <form className="grid grid-cols-1 items-end gap-3 border-b p-4 md:grid-cols-2 xl:grid-cols-[1fr_10rem_12rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); addRentItem(); }}>
            <div>
              <Label htmlFor="rentMonth">Month</Label>
              <Input id="rentMonth" value={newRentMonth} placeholder="For example, November 2026" onChange={(e) => setNewRentMonth(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="rentAmount">Amount</Label>
              <Input id="rentAmount" type="number" inputMode="decimal" step="0.01" value={newRentAmount} onChange={(e) => setNewRentAmount(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="rentDate">Date paid</Label>
              <DatePicker id="rentDate" value={newRentDate} onChange={setNewRentDate} />
            </div>
            <div>
              <Label htmlFor="rentNote">Deed with homeowner</Label>
              <Input id="rentNote" value={newRentNote} placeholder="Optional" onChange={(e) => setNewRentNote(e.target.value)} />
            </div>
            <Button type="submit"><Plus className="h-4 w-4" aria-hidden />Add</Button>
          </form>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Month</TableHead>
                <TableHead className="w-40">Amount</TableHead>
                <TableHead className="w-48">Date paid</TableHead>
                <TableHead>Deed with homeowner</TableHead>
                <TableHead className="w-16 pr-3"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rentItems.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="py-6 text-center text-muted-foreground">No entries yet.</TableCell></TableRow>
              ) : rentItems.map((item, idx) => (
                <TableRow key={item.id}>
                  <TableCell className="pl-4">
                    <Input className="h-8" aria-label={`Month, entry ${idx + 1}`} value={item.month}
                      onChange={(e) => updateRentItem(item.id, { month: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Input className="h-8 tabular-nums" aria-label={`Amount, entry ${idx + 1}`} type="number" step="0.01" value={item.amount.toString()}
                      onChange={(e) => updateRentItem(item.id, { amount: parseFloat(e.target.value || '0') })} />
                  </TableCell>
                  <TableCell>
                    <DatePicker className="[&_button]:h-8" value={(item.date || '').split('T')[0]}
                      onChange={(v) => v && updateRentItem(item.id, { date: v })} />
                  </TableCell>
                  <TableCell>
                    <Input className="h-8" aria-label={`Deed with homeowner, entry ${idx + 1}`} value={item.deedNote}
                      onChange={(e) => updateRentItem(item.id, { deedNote: e.target.value })} />
                  </TableCell>
                  <TableCell className="pr-3 text-right">{rowDelete(item.id, 'rent', item.month)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Sheet>

        {/* Gadget warranties */}
        <Sheet
          title="Gadget warranties"
          note={`${gadgetItems.length} ${gadgetItems.length === 1 ? 'gadget' : 'gadgets'}`}
          actions={<Button size="sm" variant="secondary" onClick={downloadGadgetCSV}><Download className="h-4 w-4" aria-hidden />CSV</Button>}
          bodyClassName="overflow-x-auto"
        >
          <form className="grid grid-cols-1 items-end gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.2fr_1fr_1fr_11rem_7rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); addGadgetItem(); }}>
            <div>
              <Label htmlFor="gadgetName">Gadget</Label>
              <Input id="gadgetName" value={newGadgetName} onChange={(e) => setNewGadgetName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="gadgetProduct">Product ID</Label>
              <Input id="gadgetProduct" value={newGadgetProductId} onChange={(e) => setNewGadgetProductId(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="gadgetSerial">Serial number</Label>
              <Input id="gadgetSerial" value={newGadgetSerial} onChange={(e) => setNewGadgetSerial(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="gadgetBought">Bought on</Label>
              <DatePicker id="gadgetBought" value={newGadgetPurchaseDate} onChange={setNewGadgetPurchaseDate} />
            </div>
            <div>
              <Label htmlFor="gadgetMonths">Warranty months</Label>
              <Input id="gadgetMonths" type="number" min="1" step="1" value={newGadgetWarrantyMonths} onChange={(e) => setNewGadgetWarrantyMonths(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="gadgetNote">Note</Label>
              <Input id="gadgetNote" value={newGadgetNote} placeholder="Optional" onChange={(e) => setNewGadgetNote(e.target.value)} />
            </div>
            <Button type="submit"><Plus className="h-4 w-4" aria-hidden />Add</Button>
          </form>

          <div className="border-b px-4 py-3">
            <div className="relative max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input className="pl-8" aria-label="Search gadgets" placeholder="Search product ID, serial number or name"
                value={gadgetSearchTerm} onChange={(e) => setGadgetSearchTerm(e.target.value)} />
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Gadget</TableHead>
                <TableHead>Product ID</TableHead>
                <TableHead>Serial number</TableHead>
                <TableHead className="w-48">Bought on</TableHead>
                <TableHead className="w-36">Warranty</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="w-16 pr-3"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredGadgets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-6 text-center text-muted-foreground">
                    {gadgetItems.length === 0 ? 'No gadgets yet.' : 'No gadget matches that search.'}
                  </TableCell>
                </TableRow>
              ) : filteredGadgets.map((item, idx) => {
                const warrantyEndDate = getWarrantyEndDate(item);
                const warrantyStatus = getWarrantyStatus(item);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <Input className="h-8" aria-label={`Gadget, row ${idx + 1}`} value={item.name}
                        onChange={(e) => updateGadgetItem(item.id, { name: e.target.value })} />
                    </TableCell>
                    <TableCell>
                      <Input className="h-8" aria-label={`Product ID, row ${idx + 1}`} value={item.productId}
                        onChange={(e) => updateGadgetItem(item.id, { productId: e.target.value })} />
                    </TableCell>
                    <TableCell>
                      <Input className="h-8" aria-label={`Serial number, row ${idx + 1}`} value={item.serialNumber}
                        onChange={(e) => updateGadgetItem(item.id, { serialNumber: e.target.value })} />
                    </TableCell>
                    <TableCell>
                      <DatePicker className="[&_button]:h-8" value={(item.purchaseDate || '').split('T')[0]}
                        onChange={(v) => v && updateGadgetItem(item.id, { purchaseDate: v })} />
                    </TableCell>
                    <TableCell>
                      <Input className="h-8 tabular-nums" aria-label={`Warranty months, row ${idx + 1}`} type="number" min="1" step="1" value={item.warrantyMonths.toString()}
                        onChange={(e) => updateGadgetItem(item.id, { warrantyMonths: parseInt(e.target.value || '0', 10) })} />
                      <p className="mt-1 text-xs text-muted-foreground">
                        {warrantyEndDate ? `Ends ${formatDateDhaka(warrantyEndDate)}` : 'Check the purchase date'}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Tag tone={warrantyTone(warrantyStatus.label)}>{warrantyStatus.label}</Tag>
                      <p className="mt-1 text-xs text-muted-foreground">{warrantyStatus.detail}</p>
                    </TableCell>
                    <TableCell>
                      <Input className="h-8" aria-label={`Note, row ${idx + 1}`} value={item.note}
                        onChange={(e) => updateGadgetItem(item.id, { note: e.target.value })} />
                    </TableCell>
                    <TableCell className="pr-3 text-right">{rowDelete(item.id, 'gadget', item.name)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Sheet>

        <p className="text-right text-sm text-muted-foreground">
          Transaction history and rent together <span className="font-semibold tabular-nums text-foreground">{formatCurrency(totalAll)}</span>
        </p>

        <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
              <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={handleConfirmDelete}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageBody>
    </>
  );
}
