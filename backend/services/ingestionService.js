import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { getSession } from '../db/neo4j.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function loadDataset(fileName = 'sampleData.json') {
  const filePath = path.resolve(__dirname, '..', 'data', fileName);
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

export async function ingestDataset(dataset) {
  const session = getSession();

  try {
    await session.executeWrite((tx) => tx.run('MATCH (n) DETACH DELETE n'));

    for (const customer of dataset.customers || []) {
      await session.executeWrite((tx) =>
        tx.run(
          `
          MERGE (c:Customer {customerId: $customerId})
          SET c.name = $name,
              c.region = $region
          `,
          customer
        )
      );
    }

    for (const product of dataset.products || []) {
      await session.executeWrite((tx) =>
        tx.run(
          `
          MERGE (p:Product {productId: $productId})
          SET p.name = $name,
              p.category = $category,
              p.unitPrice = $unitPrice
          `,
          product
        )
      );
    }

    for (const order of dataset.orders || []) {
      await session.executeWrite((tx) =>
        tx.run(
          `
          MATCH (c:Customer {customerId: $customerId})
          MERGE (o:Order {orderId: $orderId})
          SET o.customerId = $customerId,
              o.orderDate = $orderDate,
              o.status = $status
          MERGE (c)-[:PLACED]->(o)
          `,
          {
            orderId: order.orderId,
            customerId: order.customerId,
            orderDate: order.orderDate,
            status: order.status
          }
        )
      );

      for (const item of order.items || []) {
        await session.executeWrite((tx) =>
          tx.run(
            `
            MATCH (o:Order {orderId: $orderId})
            MATCH (p:Product {productId: $productId})
            MERGE (oi:OrderItem {orderItemId: $orderItemId})
            SET oi.quantity = $quantity,
                oi.lineAmount = $lineAmount
            MERGE (o)-[:HAS_ITEM]->(oi)
            MERGE (oi)-[:OF_PRODUCT]->(p)
            `,
            {
              orderId: order.orderId,
              orderItemId: item.orderItemId,
              productId: item.productId,
              quantity: item.quantity,
              lineAmount: item.lineAmount
            }
          )
        );
      }

      if (!order.delivery) {
        continue;
      }

      await session.executeWrite((tx) =>
        tx.run(
          `
          MATCH (o:Order {orderId: $orderId})
          MERGE (d:Delivery {deliveryId: $deliveryId})
          SET d.deliveryDate = $deliveryDate,
              d.status = $status
          MERGE (o)-[:DELIVERED_AS]->(d)
          `,
          {
            orderId: order.orderId,
            deliveryId: order.delivery.deliveryId,
            deliveryDate: order.delivery.deliveryDate,
            status: order.delivery.status
          }
        )
      );

      if (!order.delivery.invoice) {
        continue;
      }

      await session.executeWrite((tx) =>
        tx.run(
          `
          MATCH (d:Delivery {deliveryId: $deliveryId})
          MERGE (i:Invoice {invoiceId: $invoiceId})
          SET i.invoiceDate = $invoiceDate,
              i.totalAmount = $totalAmount
          MERGE (d)-[:BILLED_AS]->(i)
          `,
          {
            deliveryId: order.delivery.deliveryId,
            invoiceId: order.delivery.invoice.invoiceId,
            invoiceDate: order.delivery.invoice.invoiceDate,
            totalAmount: order.delivery.invoice.totalAmount
          }
        )
      );

      if (!order.delivery.invoice.payment) {
        continue;
      }

      await session.executeWrite((tx) =>
        tx.run(
          `
          MATCH (i:Invoice {invoiceId: $invoiceId})
          MERGE (p:Payment {paymentId: $paymentId})
          SET p.paymentDate = $paymentDate,
              p.amount = $amount,
              p.method = $method,
              p.status = $status
          MERGE (i)-[:PAID_BY]->(p)
          `,
          {
            invoiceId: order.delivery.invoice.invoiceId,
            paymentId: order.delivery.invoice.payment.paymentId,
            paymentDate: order.delivery.invoice.payment.paymentDate,
            amount: order.delivery.invoice.payment.amount,
            method: order.delivery.invoice.payment.method,
            status: order.delivery.invoice.payment.status
          }
        )
      );
    }

    return { success: true };
  } finally {
    await session.close();
  }
}

export async function ingestSampleDataset() {
  const dataset = await loadDataset('sampleData.json');
  return ingestDataset(dataset);
}
