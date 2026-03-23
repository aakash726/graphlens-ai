function pick(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function id(prefix, index) {
  return `${prefix}-${String(index).padStart(4, '0')}`;
}

export function buildMockEnterpriseGraph() {
  const nodes = [];
  const edges = [];

  const regions = ['North', 'South', 'East', 'West', 'Central'];
  const categories = ['Industrial', 'Medical', 'Consumer', 'Logistics', 'Retail'];
  const paymentMethods = ['bank_transfer', 'wire', 'card', 'ach'];

  const customerCount = 18;
  const ordersPerCustomer = 5;
  const itemsPerOrder = 2;

  let orderIndex = 1;
  let orderItemIndex = 1;
  let deliveryIndex = 1;
  let invoiceIndex = 1;
  let paymentIndex = 1;

  const products = [];
  for (let i = 1; i <= 32; i += 1) {
    const productId = id('P', i);
    const productNode = {
      id: productId,
      label: 'Product',
      name: `Product ${i}`,
      category: pick(categories)
    };
    products.push(productNode);
    nodes.push(productNode);
  }

  for (let customer = 1; customer <= customerCount; customer += 1) {
    const customerId = id('C', customer);
    nodes.push({
      id: customerId,
      label: 'Customer',
      name: `Customer ${customer}`,
      region: pick(regions)
    });

    for (let o = 0; o < ordersPerCustomer; o += 1) {
      const orderId = id('O', orderIndex++);
      nodes.push({
        id: orderId,
        label: 'Order',
        status: pick(['processing', 'shipped', 'delivered', 'invoiced']),
        orderDate: `2026-0${1 + (o % 7)}-${String(10 + (o % 16)).padStart(2, '0')}`
      });
      edges.push({ id: `E-${customerId}-${orderId}`, source: customerId, target: orderId, label: 'PLACED' });

      let hasDelivery = Math.random() > 0.08;
      let hasInvoice = hasDelivery && Math.random() > 0.12;
      let hasPayment = hasInvoice && Math.random() > 0.18;

      for (let j = 0; j < itemsPerOrder; j += 1) {
        const orderItemId = id('OI', orderItemIndex++);
        const product = pick(products);
        nodes.push({
          id: orderItemId,
          label: 'OrderItem',
          quantity: 1 + Math.floor(Math.random() * 12),
          lineAmount: 90 + Math.floor(Math.random() * 1200)
        });
        edges.push({ id: `E-${orderId}-${orderItemId}`, source: orderId, target: orderItemId, label: 'HAS_ITEM' });
        edges.push({ id: `E-${orderItemId}-${product.id}`, source: orderItemId, target: product.id, label: 'OF_PRODUCT' });
      }

      if (hasDelivery) {
        const deliveryId = id('D', deliveryIndex++);
        nodes.push({
          id: deliveryId,
          label: 'Delivery',
          status: pick(['in_transit', 'delivered', 'delayed'])
        });
        edges.push({ id: `E-${orderId}-${deliveryId}`, source: orderId, target: deliveryId, label: 'DELIVERED_AS' });

        if (hasInvoice) {
          const invoiceId = id('I', invoiceIndex++);
          nodes.push({
            id: invoiceId,
            label: 'Invoice',
            totalAmount: 500 + Math.floor(Math.random() * 4000)
          });
          edges.push({ id: `E-${deliveryId}-${invoiceId}`, source: deliveryId, target: invoiceId, label: 'BILLED_AS' });

          if (hasPayment) {
            const paymentId = id('PAY', paymentIndex++);
            nodes.push({
              id: paymentId,
              label: 'Payment',
              amount: 500 + Math.floor(Math.random() * 4000),
              method: pick(paymentMethods),
              status: pick(['paid', 'settled'])
            });
            edges.push({ id: `E-${invoiceId}-${paymentId}`, source: invoiceId, target: paymentId, label: 'PAID_BY' });
          }
        }
      }
    }
  }

  return { nodes, edges };
}
