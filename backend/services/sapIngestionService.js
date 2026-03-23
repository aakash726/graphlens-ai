import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import { getSession } from '../db/neo4j.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_ROOT = path.resolve(__dirname, '..', '..', 'sap-order-to-cash-dataset', 'sap-o2c-data');

async function getJsonlFiles(folderName) {
  const folderPath = path.join(DATA_ROOT, folderName);
  const entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.jsonl'))
    .map((entry) => path.join(folderPath, entry.name))
    .sort();
}

async function* iterateJsonlRecords(folderName) {
  const files = await getJsonlFiles(folderName);
  for (const filePath of files) {
    const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
    const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });

    for await (const line of reader) {
      if (!line || !line.trim()) {
        continue;
      }

      try {
        yield JSON.parse(line);
      } catch {
        // Skip malformed lines but continue ingestion.
      }
    }
  }
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clean(value) {
  return value === undefined ? null : value;
}

async function ingestFolderInBatches(folderName, mapRecord, writeBatch, batchSize = 1000) {
  const stats = { scanned: 0, written: 0 };
  let batch = [];

  for await (const raw of iterateJsonlRecords(folderName)) {
    stats.scanned += 1;
    const mapped = mapRecord(raw);
    if (!mapped) {
      continue;
    }
    batch.push(mapped);

    if (batch.length >= batchSize) {
      await writeBatch(batch);
      stats.written += batch.length;
      batch = [];
    }
  }

  if (batch.length > 0) {
    await writeBatch(batch);
    stats.written += batch.length;
  }

  return stats;
}

export async function ingestSapDataset(options = {}) {
  const clearExisting = options.clearExisting !== false;
  const batchSize = Number(options.batchSize || 1000);
  const session = getSession();
  const summary = {};

  try {
    if (clearExisting) {
      await session.executeWrite((tx) => tx.run('MATCH (n) DETACH DELETE n'));
    }

    summary.customers = await ingestFolderInBatches(
      'business_partners',
      (row) => {
        const customerId = row.customer || row.businessPartner;
        if (!customerId) {
          return null;
        }

        return {
          customerId,
          businessPartner: row.businessPartner || customerId,
          name: clean(row.businessPartnerName || row.businessPartnerFullName || row.organizationBpName1 || row.businessPartner),
          category: clean(row.businessPartnerCategory),
          grouping: clean(row.businessPartnerGrouping),
          isBlocked: Boolean(row.businessPartnerIsBlocked)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (c:Customer {customerId: row.customerId})
            SET c.businessPartner = row.businessPartner,
                c.name = coalesce(row.name, c.name),
                c.category = row.category,
                c.grouping = row.grouping,
                c.isBlocked = row.isBlocked
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.customerAddresses = await ingestFolderInBatches(
      'business_partner_addresses',
      (row) => {
        const customerId = row.businessPartner;
        if (!customerId) {
          return null;
        }

        return {
          customerId,
          city: clean(row.cityName),
          region: clean(row.region),
          country: clean(row.country),
          postalCode: clean(row.postalCode),
          streetName: clean(row.streetName),
          addressId: clean(row.addressId)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (c:Customer {customerId: row.customerId})
            SET c.city = coalesce(row.city, c.city),
                c.region = coalesce(row.region, c.region),
                c.country = coalesce(row.country, c.country),
                c.postalCode = coalesce(row.postalCode, c.postalCode),
                c.streetName = coalesce(row.streetName, c.streetName),
                c.addressId = coalesce(row.addressId, c.addressId)
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.products = await ingestFolderInBatches(
      'products',
      (row) => {
        if (!row.product) {
          return null;
        }

        return {
          productId: row.product,
          productType: clean(row.productType),
          productGroup: clean(row.productGroup),
          baseUnit: clean(row.baseUnit),
          division: clean(row.division),
          netWeight: toNumber(row.netWeight),
          grossWeight: toNumber(row.grossWeight),
          isMarkedForDeletion: Boolean(row.isMarkedForDeletion)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (p:Product {productId: row.productId})
            SET p.productType = row.productType,
                p.productGroup = row.productGroup,
                p.baseUnit = row.baseUnit,
                p.division = row.division,
                p.netWeight = row.netWeight,
                p.grossWeight = row.grossWeight,
                p.isMarkedForDeletion = row.isMarkedForDeletion
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.productDescriptions = await ingestFolderInBatches(
      'product_descriptions',
      (row) => {
        if (!row.product) {
          return null;
        }

        return {
          productId: row.product,
          language: clean(row.language),
          productDescription: clean(row.productDescription)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (p:Product {productId: row.productId})
            SET p.name = coalesce(row.productDescription, p.name),
                p.language = coalesce(row.language, p.language)
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.orders = await ingestFolderInBatches(
      'sales_order_headers',
      (row) => {
        if (!row.salesOrder) {
          return null;
        }

        return {
          orderId: row.salesOrder,
          customerId: row.soldToParty,
          orderType: clean(row.salesOrderType),
          salesOrganization: clean(row.salesOrganization),
          distributionChannel: clean(row.distributionChannel),
          orderDate: clean(row.creationDate),
          requestedDeliveryDate: clean(row.requestedDeliveryDate),
          status: clean(row.overallDeliveryStatus),
          totalNetAmount: toNumber(row.totalNetAmount),
          transactionCurrency: clean(row.transactionCurrency)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (c:Customer {customerId: row.customerId})
            ON CREATE SET c.name = coalesce(c.name, row.customerId)
            MERGE (o:SalesOrder:Order {orderId: row.orderId})
            SET o.customerId = row.customerId,
                o.orderType = row.orderType,
                o.salesOrganization = row.salesOrganization,
                o.distributionChannel = row.distributionChannel,
                o.orderDate = row.orderDate,
                o.requestedDeliveryDate = row.requestedDeliveryDate,
                o.status = row.status,
                o.totalNetAmount = row.totalNetAmount,
                o.transactionCurrency = row.transactionCurrency
            MERGE (c)-[:PLACED]->(o)
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.orderItems = await ingestFolderInBatches(
      'sales_order_items',
      (row) => {
        if (!row.salesOrder || !row.salesOrderItem) {
          return null;
        }

        const orderItemId = `${row.salesOrder}-${row.salesOrderItem}`;
        return {
          orderId: row.salesOrder,
          orderItemId,
          salesOrderItem: row.salesOrderItem,
          productId: clean(row.material),
          quantity: toNumber(row.requestedQuantity),
          quantityUnit: clean(row.requestedQuantityUnit),
          lineAmount: toNumber(row.netAmount),
          transactionCurrency: clean(row.transactionCurrency)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (o:SalesOrder:Order {orderId: row.orderId})
            MERGE (oi:OrderItem {orderItemId: row.orderItemId})
            SET oi.salesOrderItem = row.salesOrderItem,
                oi.quantity = row.quantity,
                oi.quantityUnit = row.quantityUnit,
                oi.lineAmount = row.lineAmount,
                oi.transactionCurrency = row.transactionCurrency
            MERGE (o)-[:HAS_ITEM]->(oi)
            FOREACH (_ IN CASE WHEN row.productId IS NULL OR row.productId = '' THEN [] ELSE [1] END |
              MERGE (p:Product {productId: row.productId})
              MERGE (oi)-[:OF_PRODUCT]->(p)
            )
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.deliveries = await ingestFolderInBatches(
      'outbound_delivery_headers',
      (row) => {
        if (!row.deliveryDocument) {
          return null;
        }

        return {
          deliveryId: row.deliveryDocument,
          creationDate: clean(row.creationDate),
          status: clean(row.overallGoodsMovementStatus),
          pickingStatus: clean(row.overallPickingStatus),
          shippingPoint: clean(row.shippingPoint)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (d:Delivery {deliveryId: row.deliveryId})
            SET d.creationDate = row.creationDate,
                d.status = row.status,
                d.pickingStatus = row.pickingStatus,
                d.shippingPoint = row.shippingPoint
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.orderDeliveryLinks = await ingestFolderInBatches(
      'outbound_delivery_items',
      (row) => {
        if (!row.deliveryDocument || !row.referenceSdDocument) {
          return null;
        }

        return {
          deliveryId: row.deliveryDocument,
          orderId: row.referenceSdDocument
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MATCH (o:SalesOrder {orderId: row.orderId})
            MERGE (d:Delivery {deliveryId: row.deliveryId})
            MERGE (o)-[:DELIVERED_AS]->(d)
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.invoices = await ingestFolderInBatches(
      'billing_document_headers',
      (row) => {
        if (!row.billingDocument) {
          return null;
        }

        return {
          invoiceId: row.billingDocument,
          invoiceDate: clean(row.billingDocumentDate),
          creationDate: clean(row.creationDate),
          totalAmount: toNumber(row.totalNetAmount),
          transactionCurrency: clean(row.transactionCurrency),
          accountingDocument: clean(row.accountingDocument),
          soldToParty: clean(row.soldToParty),
          isCancelled: Boolean(row.billingDocumentIsCancelled)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (i:Invoice {invoiceId: row.invoiceId})
            SET i.invoiceDate = row.invoiceDate,
                i.creationDate = row.creationDate,
                i.totalAmount = row.totalAmount,
                i.transactionCurrency = row.transactionCurrency,
                i.accountingDocument = row.accountingDocument,
                i.soldToParty = row.soldToParty,
                i.isCancelled = row.isCancelled
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.journalEntries = await ingestFolderInBatches(
      'journal_entry_items_accounts_receivable',
      (row) => {
        if (!row.accountingDocument || !row.accountingDocumentItem) {
          return null;
        }

        return {
          journalEntryId: `${row.accountingDocument}-${row.accountingDocumentItem}`,
          accountingDocument: row.accountingDocument,
          accountingDocumentItem: row.accountingDocumentItem,
          companyCode: clean(row.companyCode),
          fiscalYear: clean(row.fiscalYear),
          postingDate: clean(row.postingDate),
          documentDate: clean(row.documentDate),
          amountInTransactionCurrency: toNumber(row.amountInTransactionCurrency),
          transactionCurrency: clean(row.transactionCurrency),
          customerId: clean(row.customer),
          invoiceId: clean(row.referenceDocument)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (j:JournalEntry {journalEntryId: row.journalEntryId})
            SET j.accountingDocument = row.accountingDocument,
                j.accountingDocumentItem = row.accountingDocumentItem,
                j.companyCode = row.companyCode,
                j.fiscalYear = row.fiscalYear,
                j.postingDate = row.postingDate,
                j.documentDate = row.documentDate,
                j.amountInTransactionCurrency = row.amountInTransactionCurrency,
                j.transactionCurrency = row.transactionCurrency,
                j.customerId = row.customerId,
                j.invoiceId = row.invoiceId

            FOREACH (_ IN CASE WHEN row.invoiceId IS NULL OR row.invoiceId = '' THEN [] ELSE [1] END |
              MERGE (i:Invoice {invoiceId: row.invoiceId})
              MERGE (i)-[:POSTED_AS]->(j)
            )
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.deliveryInvoiceLinks = await ingestFolderInBatches(
      'billing_document_items',
      (row) => {
        if (!row.billingDocument || !row.referenceSdDocument) {
          return null;
        }

        return {
          invoiceId: row.billingDocument,
          deliveryId: row.referenceSdDocument
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MATCH (i:Invoice {invoiceId: row.invoiceId})
            MERGE (d:Delivery {deliveryId: row.deliveryId})
            MERGE (d)-[:BILLED_AS]->(i)
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.payments = await ingestFolderInBatches(
      'payments_accounts_receivable',
      (row) => {
        if (!row.accountingDocument || !row.accountingDocumentItem) {
          return null;
        }

        return {
          paymentId: `${row.accountingDocument}-${row.accountingDocumentItem}`,
          accountingDocument: row.accountingDocument,
          accountingDocumentItem: row.accountingDocumentItem,
          paymentDate: clean(row.clearingDate || row.postingDate),
          amount: toNumber(row.amountInTransactionCurrency),
          transactionCurrency: clean(row.transactionCurrency),
          customerId: clean(row.customer)
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (p:Payment {paymentId: row.paymentId})
            SET p.accountingDocument = row.accountingDocument,
                p.accountingDocumentItem = row.accountingDocumentItem,
                p.paymentDate = row.paymentDate,
                p.amount = row.amount,
                p.transactionCurrency = row.transactionCurrency,
                p.customerId = row.customerId,
                p.status = CASE WHEN row.paymentDate IS NULL THEN 'open' ELSE 'paid' END
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.invoicePaymentLinks = await ingestFolderInBatches(
      'payments_accounts_receivable',
      (row) => {
        if (!row.accountingDocument || !row.accountingDocumentItem) {
          return null;
        }

        return {
          paymentId: `${row.accountingDocument}-${row.accountingDocumentItem}`,
          accountingDocument: row.accountingDocument,
          invoiceId: row.invoiceReference || null
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MERGE (p:Payment {paymentId: row.paymentId})
            WITH p, row
            OPTIONAL MATCH (invoiceByDoc:Invoice {accountingDocument: row.accountingDocument})
            OPTIONAL MATCH (invoiceByRef:Invoice {invoiceId: row.invoiceId})
            WITH p, coalesce(invoiceByRef, invoiceByDoc) AS invoice
            FOREACH (_ IN CASE WHEN invoice IS NULL THEN [] ELSE [1] END |
              MERGE (invoice)-[:PAID_BY]->(p)
            )
            `,
            { rows }
          )
        ),
      batchSize
    );

    summary.journalPaymentLinks = await ingestFolderInBatches(
      'payments_accounts_receivable',
      (row) => {
        if (!row.accountingDocument || !row.accountingDocumentItem) {
          return null;
        }

        return {
          journalEntryId: `${row.accountingDocument}-${row.accountingDocumentItem}`,
          paymentId: `${row.accountingDocument}-${row.accountingDocumentItem}`
        };
      },
      (rows) =>
        session.executeWrite((tx) =>
          tx.run(
            `
            UNWIND $rows AS row
            MATCH (j:JournalEntry {journalEntryId: row.journalEntryId})
            MATCH (p:Payment {paymentId: row.paymentId})
            MERGE (j)-[:SETTLED_BY]->(p)
            `,
            { rows }
          )
        ),
      batchSize
    );

    return {
      success: true,
      dataRoot: DATA_ROOT,
      clearExisting,
      batchSize,
      summary
    };
  } finally {
    await session.close();
  }
}
