import neo4j from 'neo4j-driver';
import dotenv from 'dotenv';

dotenv.config();

const { NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD } = process.env;

if (!NEO4J_URI || !NEO4J_USER || !NEO4J_PASSWORD) {
  console.warn('[neo4j] Missing connection settings. Set NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD.');
}

const driver = neo4j.driver(
  NEO4J_URI || 'bolt://localhost:7687',
  neo4j.auth.basic(NEO4J_USER || 'neo4j', NEO4J_PASSWORD || 'neo4j')
);

export function getSession() {
  return driver.session();
}

export async function verifyConnection() {
  await driver.verifyConnectivity();
}

export async function closeDriver() {
  await driver.close();
}

export { neo4j };
